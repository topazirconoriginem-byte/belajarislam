-- 0027 Feedback alur peserta & peran (10 Des 2026):
--  1. finance & privacy_admin digabung ke admin/super_admin: admin otomatis memenuhi cek kedua peran itu.
--     Enum & baris user_roles lama tetap ada (tidak merusak data); UI tidak lagi menawarkan kedua peran.
--  2. Tes penempatan percakapan: intake singkat + rekaman Surat Al-Fatihah (cukup 1 rekaman).
--  3. Rekaman tes penempatan disimpan sementara (default 7 hari) lalu dihapus oleh cron retention.
--  4. Hasil tes = rekomendasi level + (opsional) kelas spesifik / privat dari pengajar.
--  5. Bypass pembayaran untuk simulasi end-to-end (policy `payment.bypass`).
-- Idempoten.

-- ---------------------------------------------------------------------------
-- 1. Peran: admin/super_admin ⊇ finance, privacy_admin
-- ---------------------------------------------------------------------------
create or replace function public.has_role(p_role public.app_role, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = p_user and role = p_role)
      or (p_role in ('admin', 'finance', 'privacy_admin')
          and exists (select 1 from public.user_roles where user_id = p_user and role in ('admin', 'super_admin')))
$$;

create or replace function public.has_any_role(p_roles public.app_role[], p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = p_user and role = any (p_roles))
      or (p_roles && array['admin', 'finance', 'privacy_admin']::public.app_role[]
          and exists (select 1 from public.user_roles where user_id = p_user and role in ('admin', 'super_admin')))
$$;

-- ---------------------------------------------------------------------------
-- 2. Kebijakan baru
-- ---------------------------------------------------------------------------
insert into public.policy_settings (key, value, description) values
  ('payment.bypass', 'true', 'Lewati pembayaran (order langsung lunas, metode BYPASS) untuk simulasi end-to-end. Matikan sebelum menerima pembayaran sungguhan'),
  ('placement.min_recordings', '1', 'Jumlah rekaman minimal tes penempatan (alur percakapan: 1 = Surat Al-Fatihah)'),
  ('placement.audio_retention_days', '7', 'Rekaman tes penempatan disimpan sementara lalu dihapus otomatis (hari)')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 3. Skema tes penempatan
-- ---------------------------------------------------------------------------
alter table public.placement_passages add column if not exists code text unique;
alter table public.placement_tests add column if not exists intake jsonb;
alter table public.placement_recordings add column if not exists purged_at timestamptz;
alter table public.placement_results add column if not exists recommended_class_id uuid references public.classes (id);
alter table public.placement_results add column if not exists recommended_format text
  check (recommended_format in ('group', 'private'));

-- Bacaan utama: Surat Al-Fatihah. Teks ayat TIDAK disimpan di sini — UI menampilkan dari quran_ayahs
-- (sumber resmi, PRD §13.1) atau meminta peserta membaca dari hafalan/mushafnya sendiri.
insert into public.placement_passages (code, tier, title, text_ar, hint, sort_order)
select 'fatihah', 0, 'Surat Al-Fatihah', 'سُورَةُ الفَاتِحَة',
       'Baca ayat 1–7 dengan tenang dari hafalan atau mushafmu. Tidak apa-apa bila masih terbata-bata.', -1
 where not exists (select 1 from public.placement_passages where code = 'fatihah');

create or replace function public.rpc_submit_placement(p_test uuid, p_quiz_attempt uuid default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.placement_tests where id = p_test and user_id = auth.uid() and status = 'in_progress') then
    perform public.nhw_raise('FORBIDDEN', 'Tes tidak ditemukan');
  end if;
  if (select count(*) from public.placement_recordings where test_id = p_test)
     < coalesce((public.setting('placement.min_recordings'))::int, 1) then
    perform public.nhw_raise('INCOMPLETE', 'Rekam bacaan Surat Al-Fatihah dulu');
  end if;
  update public.placement_tests set status = 'submitted', submitted_at = now(), quiz_attempt_id = p_quiz_attempt,
         due_at = now() + make_interval(hours => (public.setting('placement.review_sla_hours'))::int)
   where id = p_test;
  insert into public.learning_events (user_id, event, ref_id) values (auth.uid(), 'PLACEMENT_SUBMITTED', p_test);
end $$;

-- Jawaban percakapan pembuka (pengalaman mengaji, tujuan, waktu luang). Hanya pemilik selama tes berjalan.
create or replace function public.rpc_save_placement_intake(p_test uuid, p_intake jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.placement_tests where id = p_test and user_id = auth.uid() and status = 'in_progress') then
    perform public.nhw_raise('FORBIDDEN', 'Tes tidak ditemukan');
  end if;
  if jsonb_typeof(p_intake) <> 'object' or length(p_intake::text) > 2000 then
    perform public.nhw_raise('INVALID', 'Jawaban tidak valid');
  end if;
  update public.placement_tests set intake = p_intake where id = p_test;
end $$;
grant execute on function public.rpc_save_placement_intake(uuid, jsonb) to authenticated, service_role;

-- Rekomendasi kelas: pengajar memilih level + (opsional) kelas kelompok yang dibuka di level itu, atau privat.
create or replace function public.rpc_recommend_placement_class(p_test uuid, p_class uuid, p_format text)
returns void language plpgsql security definer set search_path = public as $$
declare v_level uuid;
begin
  if not public.has_any_role(array['teacher', 'musyrif']::public.app_role[]) then
    perform public.nhw_raise('FORBIDDEN', 'Hanya pengajar atau musyrif');
  end if;
  select recommended_level_id into v_level from public.placement_results where test_id = p_test and scored_by = auth.uid();
  if v_level is null and not public.has_role('musyrif') then
    perform public.nhw_raise('FORBIDDEN', 'Hanya penilai tes ini');
  end if;
  if p_format not in ('group', 'private') then perform public.nhw_raise('INVALID', 'Format tidak valid'); end if;
  if p_class is not null and not exists (
       select 1 from public.classes c join public.placement_results r on r.test_id = p_test
        where c.id = p_class and c.level_id = r.recommended_level_id and c.status in ('open', 'confirmed')) then
    perform public.nhw_raise('INVALID', 'Kelas harus terbuka dan sesuai level rekomendasi');
  end if;
  update public.placement_results set recommended_class_id = p_class, recommended_format = p_format where test_id = p_test;
end $$;
grant execute on function public.rpc_recommend_placement_class(uuid, uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Retensi rekaman tes penempatan (cron retention, service role)
-- ---------------------------------------------------------------------------
create or replace function public.svc_placement_purge_candidates(p_limit int default 500)
returns table (recording_id uuid, audio_path text) language sql stable security definer set search_path = public as $$
  select id, audio_path from public.placement_recordings
   where purged_at is null
     and created_at < now() - make_interval(days => coalesce((public.setting('placement.audio_retention_days'))::int, 7))
   order by created_at limit p_limit
$$;

create or replace function public.svc_mark_placement_purged(p_ids uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.placement_recordings set purged_at = now() where id = any (p_ids) and purged_at is null;
  get diagnostics n = row_count;
  perform public.log_audit('PLACEMENT_AUDIO_PURGED', 'placement_recordings', null, null, jsonb_build_object('count', n));
  return n;
end $$;

revoke execute on function public.rpc_save_placement_intake(uuid, jsonb), public.rpc_recommend_placement_class(uuid, uuid, text) from public, anon;
revoke execute on function public.svc_placement_purge_candidates(int), public.svc_mark_placement_purged(uuid[]) from public, anon, authenticated;
grant execute on function public.svc_placement_purge_candidates(int), public.svc_mark_placement_purged(uuid[]) to service_role;

-- Ajakan tes penempatan aktif: titik masuk peserta baru (feedback 10 Des 2026)
update public.policy_settings set value = 'true'::jsonb where key = 'feature.placement_test' and value = 'false'::jsonb;
