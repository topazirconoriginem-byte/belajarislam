-- =============================================================================
-- 0036 Trial kelas 1-on-1: langkah pertama belajar di ilmuone, menggantikan tes penempatan rekaman.
--  Alur: pilih program & jadwal → bayar (manual) → sesi live dengan pengajar → saran kelas.
--  Trial = kelas privat `purpose = 'trial'` tanpa rencana sesi, sehingga sesi, presensi, dan link live memakai jalur
--  yang sama. Satu link Zoom tetap per pengajar (teacher_meeting_rooms) dipasang otomatis saat trial lunas.
--  Hasil trial = saran kelas & catatan, tanpa skor rubrik.
-- =============================================================================
insert into public.policy_settings (key, value, description) values
  ('feature.trial', 'true', 'Trial kelas 1-on-1 sebagai langkah pertama peserta baru'),
  ('trial.min_lead_hours', '24', 'Trial dipesan paling cepat berapa jam sebelum sesi (memberi waktu konfirmasi pembayaran manual)'),
  ('honor.trial_per_session', '0', 'Honor pengajar per sesi trial (Rp)')
on conflict (key) do nothing;

-- Tes penempatan rekaman diganti trial. Kode & datanya tetap ada.
update public.policy_settings set value = 'false' where key = 'feature.placement_test';

insert into public.products (kind, name, description, price_idr, session_minutes, audience, max_participants)
select 'trial', 'Trial kelas 1-on-1', 'Kenalan dengan pengajar, coba membaca, lalu dapatkan saran kelas.', 35000, 30, 'individual', 1
 where not exists (select 1 from public.products where kind = 'trial');

alter table public.classes add column if not exists purpose text not null default 'regular' check (purpose in ('regular', 'trial'));

-- ---------------------------------------------------------------------------
-- Link Zoom tetap per pengajar: hanya pemilik & admin. Peserta tetap lewat rpc_get_join_url.
-- ---------------------------------------------------------------------------
create table public.teacher_meeting_rooms (
  teacher_id uuid primary key references public.teacher_profiles (user_id) on delete cascade,
  join_url   text not null check (join_url ~ '^https://'),
  updated_at timestamptz not null default now()
);
alter table public.teacher_meeting_rooms enable row level security;
revoke all on public.teacher_meeting_rooms from anon, authenticated;
grant select on public.teacher_meeting_rooms to authenticated;
create policy tmr_read on public.teacher_meeting_rooms for select to authenticated using (teacher_id = auth.uid() or public.is_ops());

create table public.trials (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references public.profiles (id) on delete cascade,
  program_id           uuid not null references public.programs (id),
  teacher_id           uuid not null references public.teacher_profiles (user_id),
  class_id             uuid not null unique references public.classes (id) on delete cascade,
  session_id           uuid not null unique references public.sessions (id) on delete cascade,
  order_id             uuid not null unique references public.orders (id),
  intake               jsonb not null default '{}'::jsonb,
  status               text not null default 'pending_payment'
                       check (status in ('pending_payment', 'scheduled', 'completed', 'no_show', 'cancelled', 'expired')),
  cancel_reason        text,
  recommended_level_id uuid references public.levels (id),
  recommended_class_id uuid references public.classes (id) on delete set null,
  recommended_format   text check (recommended_format in ('group', 'private')),
  result_note          text check (char_length(result_note) <= 2000),
  result_by            uuid references public.profiles (id),
  result_at            timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create unique index trials_one_active on public.trials (user_id) where status in ('pending_payment', 'scheduled');
create index on public.trials (teacher_id, status);
create index on public.trials (program_id);
create index on public.trials (recommended_level_id);
create index on public.trials (recommended_class_id);
create index on public.trials (result_by);
create trigger trials_touch before update on public.trials for each row execute function public.touch_updated_at();
alter table public.trials enable row level security;
revoke all on public.trials from anon, authenticated;
grant select on public.trials to authenticated;
create policy trials_read on public.trials for select to authenticated using (
  user_id = auth.uid() or teacher_id = auth.uid() or public.is_ops() or public.supervises_teacher(teacher_id));
-- Pemesan melihat jadwal trialnya sejak belum bayar (is_class_member baru berlaku setelah aktif)
create policy sessions_trial_owner on public.sessions for select to authenticated using (
  exists (select 1 from public.trials t where t.session_id = sessions.id and t.user_id = auth.uid()));

-- Harga & durasi trial untuk pengunjung; kosong bila trial sedang ditutup
create or replace function public.rpc_trial_offer()
returns table (price_idr bigint, minutes int) language sql stable security definer set search_path = public as $$
  select p.price_idr::bigint, coalesce(p.session_minutes, 30) from public.products p
   where p.kind = 'trial' and p.active and public.feature_on('feature.trial') order by p.created_at limit 1
$$;
revoke execute on function public.rpc_trial_offer() from public;
grant execute on function public.rpc_trial_offer() to anon, authenticated, service_role;

create or replace function public.rpc_set_meeting_room(p_join_url text, p_teacher uuid default auth.uid())
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (p_teacher = auth.uid() and public.has_role('teacher')) and not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Tidak berwenang'); end if;
  if not exists (select 1 from public.teacher_profiles where user_id = p_teacher) then perform public.nhw_raise('NOT_FOUND', 'Pengajar tidak ditemukan'); end if;
  if coalesce(p_join_url, '') !~ '^https://\S+$' then perform public.nhw_raise('BAD_INPUT', 'Link harus diawali https://'); end if;
  insert into public.teacher_meeting_rooms (teacher_id, join_url) values (p_teacher, p_join_url)
  on conflict (teacher_id) do update set join_url = excluded.join_url, updated_at = now();
  -- Trial yang sudah terjadwal ikut memakai link baru
  update public.session_meeting_links m set join_url = p_join_url, host_url = null, updated_by = auth.uid(), updated_at = now()
    from public.trials t join public.sessions s on s.id = t.session_id
   where m.session_id = t.session_id and t.teacher_id = p_teacher and t.status = 'scheduled' and s.end_at > now();
  perform public.log_audit('MEETING_ROOM_SET', 'teacher_meeting_rooms', p_teacher::text, null, '{}'::jsonb);
end $$;

-- ---------------------------------------------------------------------------
-- Penahanan jadwal: cron hanya harian, jadi juga dipanggil setiap kali jadwal dibaca/dipesan.
-- ---------------------------------------------------------------------------
create or replace function public.fn_release_expired_trials()
returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select t.* from public.trials t join public.orders o on o.id = t.order_id
            where t.status = 'pending_payment' and o.status <> 'paid' and (o.status <> 'pending' or o.expires_at < now())
            for update of t skip locked loop
    update public.trials set status = 'expired' where id = r.id;
    update public.sessions set status = 'cancelled', cancel_reason = 'trial_unpaid' where id = r.session_id and status = 'scheduled';
    update public.class_members set status = 'withdrawn', left_at = now() where class_id = r.class_id and status = 'held';
    update public.orders set status = 'expired' where id = r.order_id and status = 'pending';
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.fn_trial_minutes()
returns int language sql stable security definer set search_path = public as $$
  select coalesce((select session_minutes from public.products where kind = 'trial' and active order by created_at limit 1), 30)
$$;

-- Pengajar yang boleh menerima trial peserta ini: aktif, punya link Zoom, sesuai aturan sesama jenis.
create or replace function public.fn_trial_teachers(p_user uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select tp.user_id
    from public.teacher_profiles tp
    join public.teacher_meeting_rooms r on r.teacher_id = tp.user_id
    join public.profiles p on p.id = p_user
   where tp.status = 'active' and tp.user_id <> p_user
     and (not coalesce((public.setting('assignment.same_gender_private'))::boolean, true)
          or public.teacher_gender(tp.user_id) is not distinct from p.learning_group)
$$;

create or replace function public.fn_teacher_free(p_teacher uuid, p_start timestamptz, p_end timestamptz, p_except uuid default null)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.sessions s where s.teacher_id = p_teacher and s.status <> 'cancelled'
                        and s.id is distinct from p_except and tstzrange(s.start_at, s.end_at) && tstzrange(p_start, p_end))
$$;

create or replace function public.rpc_trial_slots(p_days int default 14)
returns table (slot_start timestamptz, teacher_id uuid, teacher_name text)
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.account_active() then perform public.nhw_raise('ACCOUNT_NOT_ACTIVE', 'Lengkapi akunmu dulu'); end if;
  perform public.fn_release_expired_trials();
  return query
  select o.start_at, tp.user_id, tp.display_name
    from public.fn_trial_teachers(auth.uid()) x(id)
    join public.teacher_profiles tp on tp.user_id = x.id
    cross join lateral public.rpc_open_slots(x.id, (now() at time zone 'Asia/Jakarta')::date, least(greatest(p_days, 1), 31), public.fn_trial_minutes()) o
   where o.start_at >= now() + make_interval(hours => (public.setting('trial.min_lead_hours'))::int)
   order by 1, 3;
end $$;

-- ---------------------------------------------------------------------------
-- Pesan trial: kelas, kursi tertahan, sesi, dan tagihan dibuat sekaligus.
-- Tanpa p_teacher, dipilih pengajar yang paling sedikit memegang trial mendatang.
-- ---------------------------------------------------------------------------
create or replace function public.rpc_book_trial(p_program uuid, p_start timestamptz, p_teacher uuid default null, p_intake jsonb default '{}'::jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_lead int := (public.setting('trial.min_lead_hours'))::int;
  v_p public.profiles; v_pr public.products; v_level uuid; v_end timestamptz; v_teacher uuid;
  v_class uuid; v_session uuid; v_order uuid; v_trial uuid; v_expires timestamptz;
begin
  perform public.fn_require_feature('feature.trial', 'Trial kelas sedang tidak dibuka');
  if not public.account_active() then perform public.nhw_raise('ACCOUNT_NOT_ACTIVE', 'Lengkapi akunmu dulu'); end if;
  if public.learner_segment(v_me) <> 'adult' then perform public.nhw_raise('SEGMENT_MISMATCH', 'Trial saat ini untuk peserta dewasa'); end if;
  if jsonb_typeof(coalesce(p_intake, '{}'::jsonb)) <> 'object' or length(p_intake::text) > 2000 then
    perform public.nhw_raise('BAD_INPUT', 'Jawaban tidak valid');
  end if;
  perform public.fn_release_expired_trials();
  if exists (select 1 from public.trials where user_id = v_me and status in ('pending_payment', 'scheduled')) then
    perform public.nhw_raise('ALREADY', 'Kamu masih punya trial yang berjalan');
  end if;
  select * into v_pr from public.products where kind = 'trial' and active order by created_at limit 1;
  if not found then perform public.nhw_raise('NOT_FOUND', 'Trial kelas sedang tidak dibuka'); end if;
  select l.id into v_level from public.levels l join public.programs pr on pr.id = l.program_id
   where pr.id = p_program and pr.status = 'published' and l.status = 'published' and l.track = 'standard'
     and l.segment = 'adult' and l.outcomes <> '[]'::jsonb
   order by l.number limit 1;
  if v_level is null then perform public.nhw_raise('BAD_INPUT', 'Pilih program'); end if;
  if p_start is null or p_start < now() + make_interval(hours => v_lead) then
    perform public.nhw_raise('TOO_SOON', 'Pilih jadwal minimal ' || v_lead || ' jam dari sekarang');
  end if;
  v_end := p_start + make_interval(mins => public.fn_trial_minutes());
  select * into v_p from public.profiles where id = v_me;

  select x.id into v_teacher from public.fn_trial_teachers(v_me) x(id)
   where (p_teacher is null or x.id = p_teacher)
     and public.teacher_is_available(x.id, p_start, v_end) and public.fn_teacher_free(x.id, p_start, v_end)
   order by (select count(*) from public.trials t where t.teacher_id = x.id and t.status in ('pending_payment', 'scheduled')), x.id limit 1;
  if v_teacher is null then perform public.nhw_raise('SLOT_UNAVAILABLE', 'Jadwal ini baru saja terisi. Pilih jadwal lain'); end if;

  insert into public.classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota, status, owner_user_id, purpose, created_by)
  values ('Trial — ' || v_p.full_name, v_level, 'private', 'adult', v_p.learning_group, v_teacher, 1, 1, 'confirmed', v_me, 'trial', v_me)
  returning id into v_class;
  begin
    insert into public.sessions (class_id, teacher_id, start_at, end_at, topic)
    values (v_class, v_teacher, p_start, v_end, 'Trial kelas') returning id into v_session;
  exception when exclusion_violation then
    perform public.nhw_raise('SLOT_UNAVAILABLE', 'Jadwal ini baru saja terisi. Pilih jadwal lain');
  end;

  v_expires := least(now() + make_interval(hours => (public.setting('payment.manual_hold_hours'))::int), p_start - interval '3 hours');
  insert into public.orders (buyer_id, beneficiary_id, subtotal_idr, total_idr, expires_at)
  values (v_me, v_me, v_pr.price_idr, v_pr.price_idr, v_expires) returning id into v_order;
  insert into public.order_items (order_id, product_id, class_id, unit_price_idr) values (v_order, v_pr.id, v_class, v_pr.price_idr);
  insert into public.class_members (class_id, user_id, status, hold_expires_at, order_id) values (v_class, v_me, 'held', v_expires, v_order);
  begin
    insert into public.trials (user_id, program_id, teacher_id, class_id, session_id, order_id, intake)
    values (v_me, p_program, v_teacher, v_class, v_session, v_order, coalesce(p_intake, '{}'::jsonb)) returning id into v_trial;
  exception when unique_violation then
    perform public.nhw_raise('ALREADY', 'Kamu masih punya trial yang berjalan');
  end;
  return v_trial;
end $$;

create or replace function public.fn_notify_trial(p_trial uuid, p_template text, p_key text)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, channel, template, payload, dedupe_key)
  select x.uid, x.ch, p_template,
         jsonb_build_object('trial_id', t.id, 'start_at', s.start_at, 'for_teacher', x.uid = t.teacher_id),
         p_template || ':' || t.id || ':' || p_key || ':' || x.uid || ':' || x.ch
    from public.trials t join public.sessions s on s.id = t.session_id
    cross join lateral (values (t.user_id, 'email'), (t.user_id, 'whatsapp'), (t.teacher_id, 'email')) x(uid, ch)
   where t.id = p_trial
  on conflict (dedupe_key) do nothing
$$;

-- ---------------------------------------------------------------------------
-- Trial lunas (dipanggil svc_apply_payment). Transfer terlambat: aktif lagi bila jadwalnya masih kosong;
-- bila sudah terisi, admin memilih jadwal baru dulu lalu mengonfirmasi ulang.
-- ---------------------------------------------------------------------------
create or replace function public.fn_activate_trial(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_t public.trials; v_s public.sessions;
begin
  select * into v_t from public.trials where order_id = p_order for update;
  if not found or v_t.status not in ('pending_payment', 'expired') then
    perform public.nhw_raise('BAD_STATE', 'Trial untuk pesanan ini sudah dibatalkan atau selesai');
  end if;
  select * into v_s from public.sessions where id = v_t.session_id for update;
  if v_s.start_at <= now() then
    perform public.nhw_raise('TRIAL_RESCHEDULE', 'Jadwal trial sudah lewat. Ganti jadwalnya di menu Trial, lalu konfirmasi lagi');
  end if;
  if exists (select 1 from public.trials where user_id = v_t.user_id and id <> v_t.id and status in ('pending_payment', 'scheduled')) then
    perform public.nhw_raise('ALREADY', 'Peserta sudah memesan trial lain. Batalkan salah satunya di menu Trial');
  end if;
  begin
    update public.sessions set status = 'scheduled', cancel_reason = null where id = v_s.id;
  exception when exclusion_violation then
    perform public.nhw_raise('TRIAL_RESCHEDULE', 'Jadwal trial sudah terisi sesi lain. Ganti jadwalnya di menu Trial, lalu konfirmasi lagi');
  end;
  update public.class_members set status = 'active', hold_expires_at = null, left_at = null where class_id = v_t.class_id and user_id = v_t.user_id;
  update public.trials set status = 'scheduled' where id = v_t.id;
  insert into public.session_meeting_links (session_id, join_url)
  select v_s.id, r.join_url from public.teacher_meeting_rooms r where r.teacher_id = v_t.teacher_id
  on conflict (session_id) do update set join_url = excluded.join_url, host_url = null, updated_at = now();
  insert into public.learning_events (user_id, event, class_id, ref_id) values (v_t.user_id, 'SESSION_SCHEDULED', v_t.class_id, v_s.id);
  perform public.fn_notify_trial(v_t.id, 'trial_scheduled', extract(epoch from v_s.start_at)::bigint::text);
end $$;

-- Peserta: sampai batas jam pembatalan. Admin: kapan saja sebelum selesai, termasuk yang kedaluwarsa (transfer terlambat).
create or replace function public.rpc_reschedule_trial(p_trial uuid, p_start timestamptz, p_teacher uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_t public.trials; v_s public.sessions; v_end timestamptz; v_teacher uuid;
  v_ops boolean := public.is_ops();
  v_hours int := (public.setting('private.cancel_free_hours'))::int;
  v_lead int := (public.setting('trial.min_lead_hours'))::int;
begin
  perform public.fn_release_expired_trials();
  select * into v_t from public.trials where id = p_trial for update;
  if not found or (v_t.user_id <> auth.uid() and not v_ops) then perform public.nhw_raise('NOT_FOUND', 'Trial tidak ditemukan'); end if;
  if v_t.status not in ('pending_payment', 'scheduled') and not (v_ops and v_t.status = 'expired') then
    perform public.nhw_raise('BAD_STATE', 'Trial ini tidak bisa dijadwal ulang');
  end if;
  select * into v_s from public.sessions where id = v_t.session_id for update;
  if p_start is null or p_start <= now() then perform public.nhw_raise('BAD_INPUT', 'Jadwal baru sudah lewat'); end if;
  if not v_ops then
    if v_s.start_at - now() < make_interval(hours => v_hours) then
      perform public.nhw_raise('TOO_LATE', 'Jadwal bisa diganti paling lambat ' || v_hours || ' jam sebelum trial. Hubungi admin');
    end if;
    if p_start < now() + make_interval(hours => v_lead) then
      perform public.nhw_raise('TOO_SOON', 'Pilih jadwal minimal ' || v_lead || ' jam dari sekarang');
    end if;
  end if;
  v_end := p_start + make_interval(mins => public.fn_trial_minutes());
  -- Admin boleh memakai jam di luar ketersediaan pengajar, tetapi tetap tidak boleh bentrok
  select x.id into v_teacher from public.fn_trial_teachers(v_t.user_id) x(id)
   where (p_teacher is null or x.id = p_teacher) and public.fn_teacher_free(x.id, p_start, v_end, v_s.id)
     and (v_ops or public.teacher_is_available(x.id, p_start, v_end))
   order by (x.id = v_t.teacher_id) desc, x.id limit 1;
  if v_teacher is null then perform public.nhw_raise('SLOT_UNAVAILABLE', 'Jadwal ini tidak tersedia. Pilih jadwal lain'); end if;

  update public.classes set teacher_id = v_teacher where id = v_t.class_id and teacher_id <> v_teacher;
  begin
    update public.sessions set teacher_id = v_teacher, start_at = p_start, end_at = v_end, status = 'scheduled', cancel_reason = null where id = v_s.id;
  exception when exclusion_violation then
    perform public.nhw_raise('SLOT_UNAVAILABLE', 'Jadwal ini baru saja terisi. Pilih jadwal lain');
  end;
  begin
    update public.trials set teacher_id = v_teacher, status = case when status = 'expired' then 'pending_payment' else status end where id = v_t.id;
  exception when unique_violation then
    perform public.nhw_raise('ALREADY', 'Peserta sudah memesan trial lain. Batalkan salah satunya dulu');
  end;

  if v_t.status = 'scheduled' then
    update public.session_meeting_links m set join_url = r.join_url, host_url = null, updated_at = now()
      from public.teacher_meeting_rooms r where m.session_id = v_s.id and r.teacher_id = v_teacher;
    perform public.fn_notify_trial(v_t.id, 'trial_rescheduled', extract(epoch from p_start)::bigint::text);
    if v_teacher <> v_t.teacher_id then
      insert into public.notifications (user_id, channel, template, payload, dedupe_key)
      values (v_t.teacher_id, 'email', 'trial_cancelled', jsonb_build_object('trial_id', v_t.id, 'start_at', v_s.start_at, 'for_teacher', true),
              'trial_moved:' || v_t.id || ':' || v_t.teacher_id || ':' || extract(epoch from v_s.start_at)::bigint)
      on conflict (dedupe_key) do nothing;
    end if;
  else
    update public.orders
       set status = 'pending',
           expires_at = least(case when v_t.status = 'expired' then now() + make_interval(hours => (public.setting('payment.manual_hold_hours'))::int) else expires_at end,
                              greatest(p_start - interval '3 hours', now() + interval '15 minutes'))
     where id = v_t.order_id;
    update public.class_members set status = 'held', left_at = null, hold_expires_at = (select expires_at from public.orders where id = v_t.order_id)
     where class_id = v_t.class_id and user_id = v_t.user_id;
  end if;
  perform public.log_audit('TRIAL_RESCHEDULED', 'trials', v_t.id::text, v_t.user_id, jsonb_build_object('from', v_s.start_at, 'to', p_start));
end $$;

-- Uang trial yang sudah dibayar dikembalikan lewat alur refund biasa (admin/keuangan).
create or replace function public.rpc_cancel_trial(p_trial uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_t public.trials; v_s public.sessions;
  v_hours int := (public.setting('private.cancel_free_hours'))::int;
  v_reason text := nullif(trim(p_reason), '');
begin
  select * into v_t from public.trials where id = p_trial for update;
  if not found or (v_t.user_id <> auth.uid() and not public.is_ops()) then perform public.nhw_raise('NOT_FOUND', 'Trial tidak ditemukan'); end if;
  if v_t.status not in ('pending_payment', 'scheduled') then perform public.nhw_raise('BAD_STATE', 'Trial ini tidak bisa dibatalkan'); end if;
  select * into v_s from public.sessions where id = v_t.session_id;
  if v_t.user_id <> auth.uid() then
    if v_reason is null then perform public.nhw_raise('REASON', 'Alasan wajib diisi'); end if;
  elsif v_t.status = 'scheduled' and v_s.start_at - now() < make_interval(hours => v_hours) then
    perform public.nhw_raise('TOO_LATE', 'Trial bisa dibatalkan paling lambat ' || v_hours || ' jam sebelumnya. Hubungi admin');
  end if;
  update public.trials set status = 'cancelled', cancel_reason = coalesce(v_reason, 'Dibatalkan peserta') where id = v_t.id;
  update public.sessions set status = 'cancelled', cancel_reason = 'trial_cancelled' where id = v_t.session_id;
  update public.class_members set status = 'withdrawn', left_at = now(), hold_expires_at = null where class_id = v_t.class_id;
  update public.classes set status = 'cancelled', status_reason = coalesce(v_reason, 'Trial dibatalkan peserta') where id = v_t.class_id;
  update public.orders set status = 'cancelled' where id = v_t.order_id and status = 'pending';
  if v_t.status = 'scheduled' then perform public.fn_notify_trial(v_t.id, 'trial_cancelled', 'x'); end if;
  perform public.log_audit('TRIAL_CANCELLED', 'trials', v_t.id::text, v_t.user_id, jsonb_build_object('reason', v_reason, 'was', v_t.status));
end $$;

-- ---------------------------------------------------------------------------
-- Hasil trial dari pengajar: kehadiran + saran kelas. Sesi & kelas trial ditutup.
-- ---------------------------------------------------------------------------
create or replace function public.rpc_submit_trial_result(
  p_trial uuid, p_present boolean, p_level uuid default null, p_class uuid default null, p_format text default null, p_note text default null
) returns void language plpgsql security definer set search_path = public as $$
declare v_t public.trials; v_s public.sessions;
begin
  select * into v_t from public.trials where id = p_trial for update;
  if not found or (v_t.teacher_id <> auth.uid() and not public.is_ops()) then perform public.nhw_raise('NOT_FOUND', 'Trial tidak ditemukan'); end if;
  if v_t.user_id = auth.uid() then perform public.nhw_raise('FORBIDDEN', 'Tidak dapat menilai diri sendiri'); end if;
  if v_t.status <> 'scheduled' then perform public.nhw_raise('BAD_STATE', 'Trial ini tidak menunggu hasil'); end if;
  select * into v_s from public.sessions where id = v_t.session_id for update;
  if v_s.start_at > now() then perform public.nhw_raise('TOO_EARLY', 'Hasil bisa diisi setelah trial dimulai'); end if;
  if p_present is null then perform public.nhw_raise('BAD_INPUT', 'Isi kehadiran peserta'); end if;
  if p_present then
    if not exists (select 1 from public.levels l where l.id = p_level and l.program_id = v_t.program_id and l.status = 'published' and l.outcomes <> '[]'::jsonb) then
      perform public.nhw_raise('BAD_INPUT', 'Pilih kelas yang disarankan');
    end if;
    if coalesce(p_format, 'group') not in ('group', 'private') then perform public.nhw_raise('BAD_INPUT', 'Format tidak valid'); end if;
    if p_class is not null and not exists (
         select 1 from public.classes c where c.id = p_class and c.level_id = p_level and c.format = 'group' and c.status in ('open', 'confirmed')) then
      perform public.nhw_raise('BAD_INPUT', 'Jadwal harus terbuka dan sesuai kelas yang disarankan');
    end if;
    if nullif(trim(p_note), '') is null then perform public.nhw_raise('BAD_INPUT', 'Tulis catatan singkat untuk peserta'); end if;
  end if;
  insert into public.attendance (session_id, user_id, status, marked_by)
  values (v_s.id, v_t.user_id, case when p_present then 'present'::public.attendance_status else 'absent'::public.attendance_status end, auth.uid())
  on conflict (session_id, user_id) do update set status = excluded.status, marked_by = excluded.marked_by, marked_at = now();
  update public.sessions set status = 'completed', completed_at = coalesce(completed_at, now()) where id = v_s.id and status <> 'completed';
  update public.class_members set status = 'completed' where class_id = v_t.class_id and user_id = v_t.user_id;
  update public.classes set status = 'running' where id = v_t.class_id and status = 'confirmed';
  update public.classes set status = 'completed' where id = v_t.class_id and status = 'running';
  update public.trials
     set status = case when p_present then 'completed' else 'no_show' end,
         recommended_level_id = case when p_present then p_level end,
         recommended_class_id = case when p_present then p_class end,
         recommended_format = case when p_present then case when p_class is not null then 'group' else p_format end end,
         result_note = nullif(trim(p_note), ''), result_by = auth.uid(), result_at = now()
   where id = v_t.id;
  if p_present then
    insert into public.learning_events (user_id, event, class_id, ref_id) values (v_t.user_id, 'SESSION_COMPLETED', v_t.class_id, v_s.id);
    insert into public.notifications (user_id, channel, template, payload, dedupe_key)
    select v_t.user_id, x.ch, 'trial_result', jsonb_build_object('trial_id', v_t.id), 'trial_result:' || v_t.id || ':' || x.ch
      from (values ('email'), ('whatsapp')) x(ch)
    on conflict (dedupe_key) do nothing;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Sambungan ke fungsi lama
-- ---------------------------------------------------------------------------
do $$
declare d text; n text; r record;
begin
  for r in select * from (values
    ('public.svc_apply_payment(text,jsonb,text,text,text,text,bigint)',
     E'      if v_item.kind = ''group_class'' then\n',
     E'      if v_item.kind = ''trial'' then\n        perform public.fn_activate_trial(v_o.id);\n      elsif v_item.kind = ''group_class'' then\n'),
    ('public.rpc_create_order(uuid,uuid,uuid,text)',
     E'  select * into v_b from public.profiles where id = p_beneficiary;\n',
     E'  if v_pr.kind = ''trial'' then perform public.nhw_raise(''BAD_INPUT'', ''Pesan trial dari halaman Trial kelas''); end if;\n  select * into v_b from public.profiles where id = p_beneficiary;\n'),
    ('public.fn_release_expired_holds()',
     E'\nbegin\n', E'\nbegin\n  perform public.fn_release_expired_trials();\n'),
    -- Bug lama: start_at/end_at bertabrakan dengan nama kolom keluaran, sehingga daftar slot selalu gagal
    ('public.rpc_open_slots(uuid,date,integer,integer)',
     E'&& tstzrange(start_at, end_at)', E'&& tstzrange(rpc_open_slots.start_at, rpc_open_slots.end_at)'),
    ('public.rpc_start_placement(uuid)',
     E'\nbegin\n', E'\nbegin\n  perform public.fn_require_feature(''feature.placement_test'', ''Tes penempatan diganti dengan trial kelas'');\n'),
    ('public.fn_generate_honor_statement(uuid,date)',
     E'  -- Setoran dinilai & ujian\n',
     E'  -- Trial: tarif khusus; peserta tidak hadir dibayar bila skema pengajar membayarnya\n'
     '  insert into public.honor_lines (statement_id, kind, ref_id, occurred_at, description, amount_idr)\n'
     '  select v_id, ''trial_session'', t.id, s.start_at, ''Trial kelas'' || case when t.status = ''no_show'' then '' (peserta tidak hadir)'' else '''' end,\n'
     '         (public.setting(''honor.trial_per_session''))::bigint\n'
     '    from public.trials t join public.sessions s on s.id = t.session_id join public.classes c on c.id = t.class_id\n'
     '   where t.teacher_id = p_teacher and s.start_at >= v_from and s.start_at < v_to\n'
     '     and (t.status = ''completed'' or (t.status = ''no_show''\n'
     '          and coalesce((public.honor_scheme_for(p_teacher, c.level_id, s.start_at::date)).pay_learner_late_cancel, true)));\n\n'
     '  -- Setoran dinilai & ujian\n')
  ) as x(fn, old, new) loop
    d := replace(pg_get_functiondef(r.fn::regprocedure), E'\r\n', E'\n');
    n := replace(d, r.old, r.new);
    if n = d then raise exception 'patch % gagal', r.fn; end if;
    execute n;
  end loop;
end $$;

revoke execute on function public.fn_release_expired_trials(), public.fn_trial_minutes(), public.fn_trial_teachers(uuid),
  public.fn_teacher_free(uuid, timestamptz, timestamptz, uuid), public.fn_notify_trial(uuid, text, text), public.fn_activate_trial(uuid)
  from public, anon, authenticated;
grant execute on function public.fn_release_expired_trials(), public.fn_trial_minutes(), public.fn_trial_teachers(uuid),
  public.fn_teacher_free(uuid, timestamptz, timestamptz, uuid), public.fn_notify_trial(uuid, text, text), public.fn_activate_trial(uuid)
  to service_role;
revoke execute on function public.rpc_set_meeting_room(text, uuid), public.rpc_trial_slots(int), public.rpc_book_trial(uuid, timestamptz, uuid, jsonb),
  public.rpc_reschedule_trial(uuid, timestamptz, uuid), public.rpc_cancel_trial(uuid, text),
  public.rpc_submit_trial_result(uuid, boolean, uuid, uuid, text, text) from public, anon;
grant execute on function public.rpc_set_meeting_room(text, uuid), public.rpc_trial_slots(int), public.rpc_book_trial(uuid, timestamptz, uuid, jsonb),
  public.rpc_reschedule_trial(uuid, timestamptz, uuid), public.rpc_cancel_trial(uuid, text),
  public.rpc_submit_trial_result(uuid, boolean, uuid, uuid, text, text) to authenticated, service_role;
