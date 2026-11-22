-- =============================================================================
-- 0018 Segmen anak (3–6 th) & profil anak yang dikelola orang tua
--  * Anak tidak punya login: orang tua membuat profil anak; auth user sintetis (tanpa password)
--    dibuat server dengan service role, dan trigger pendaftaran memvalidasi permintaan sekali pakai.
--  * Kelas anak boleh campuran (learning_group null); pengajar wajib lulus safeguarding.
--  * Notifikasi untuk akun anak dialihkan ke orang tua.
-- =============================================================================

insert into public.policy_settings (key, value, description) values
  ('segment.child_min_age', '3', 'Usia minimum peserta kelas anak (tahun)'),
  ('segment.child_max_age', '6', 'Usia maksimum peserta kelas anak (tahun)'),
  ('assignment.same_gender_child', 'false', 'Kelas anak: pengajar wajib sesama jenis dengan kelompok kelas'),
  ('feature.recitation', 'false', 'Fitur setoran rekaman audio (tugas & setoran bebas). Ujian level tetap berjalan'),
  ('feature.placement_test', 'false', 'Tampilkan ajakan tes penempatan kepada peserta'),
  ('private.max_participants', '30', 'Jumlah peserta maksimum satu kelas privat (keluarga/instansi)')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Segmen peserta
-- ---------------------------------------------------------------------------
create or replace function public.learner_segment(p_user uuid)
returns public.segment language sql stable security definer set search_path = public as $$
  select case when p.account_type = 'child' then 'child'::public.segment
              when public.age_years(p.birth_year_month) < 18 then 'minor'::public.segment
              else 'adult'::public.segment end
    from public.profiles p where p.id = p_user
$$;

create or replace function public.segment_label(p_segment public.segment)
returns text language sql immutable set search_path = public as $$
  select case p_segment when 'child' then 'anak' when 'minor' then 'remaja' else 'dewasa' end
$$;

-- ---------------------------------------------------------------------------
-- Kelas campuran: learning_group boleh kosong hanya untuk kelas anak & privat
-- ---------------------------------------------------------------------------
alter table public.classes alter column learning_group drop not null;
alter table public.classes add constraint classes_mixed_group check (
  learning_group is not null or segment = 'child' or format = 'private'
);

create or replace function public.check_teacher_assignment(
  p_teacher uuid, p_format public.class_format, p_segment public.segment, p_group public.learning_group
) returns void language plpgsql stable security definer set search_path = public as $$
declare
  v_tp public.teacher_profiles;
  v_same boolean;
begin
  select * into v_tp from public.teacher_profiles where user_id = p_teacher;
  if not found or v_tp.status <> 'active' then
    perform public.nhw_raise('TEACHER_INACTIVE', 'Pengajar tidak aktif');
  end if;
  if p_segment in ('minor', 'child') and not v_tp.can_teach_minors then
    perform public.nhw_raise('TEACHER_NO_SAFEGUARDING', 'Pengajar belum lulus pelatihan safeguarding untuk peserta anak/remaja');
  end if;
  if p_group is null then return; end if;   -- kelas campuran: aturan sesama jenis tidak berlaku
  v_same := case
    when p_format = 'private' then (public.setting('assignment.same_gender_private'))::boolean
    when p_segment = 'child'  then coalesce((public.setting('assignment.same_gender_child'))::boolean, false)
    when p_segment = 'minor'  then (public.setting('assignment.same_gender_minor'))::boolean
    else (public.setting('assignment.same_gender_adult_group'))::boolean end;
  if v_same and public.teacher_gender(p_teacher) is distinct from p_group then
    perform public.nhw_raise('ASSIGNMENT_RULE', 'Aturan penugasan: pengajar harus sesama jenis untuk kelas/sesi ini');
  end if;
end $$;

create or replace function public.check_learner_fits_class(p_learner uuid, p_class uuid)
returns void language plpgsql stable security definer set search_path = public as $$
declare
  v_p public.profiles;
  v_c public.classes;
  v_seg public.segment;
  v_age int;
begin
  select * into v_p from public.profiles where id = p_learner;
  select * into v_c from public.classes where id = p_class;
  if v_p.status <> 'active' or v_p.birth_year_month is null then
    perform public.nhw_raise('ACCOUNT_NOT_ACTIVE', 'Akun peserta belum aktif (lengkapi profil atau tunggu persetujuan wali)');
  end if;
  v_seg := public.learner_segment(p_learner);
  if v_seg <> v_c.segment then
    perform public.nhw_raise('SEGMENT_MISMATCH', 'Kelas ini untuk segmen ' || public.segment_label(v_c.segment));
  end if;
  if v_c.segment = 'child' then
    v_age := public.age_years(v_p.birth_year_month);
    if v_age < (public.setting('segment.child_min_age'))::int or v_age > (public.setting('segment.child_max_age'))::int then
      perform public.nhw_raise('AGE_RANGE', 'Kelas anak untuk usia ' || (public.setting('segment.child_min_age'))::text
                               || '–' || (public.setting('segment.child_max_age'))::text || ' tahun');
    end if;
  end if;
  if v_c.learning_group is not null and v_p.learning_group is distinct from v_c.learning_group then
    perform public.nhw_raise('GROUP_MISMATCH', 'Kelompok belajar kelas tidak sesuai');
  end if;
end $$;

-- validate_class_row: perbandingan learning_group aman untuk null
create or replace function public.validate_class_row()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.teacher_id <> old.teacher_id or new.segment <> old.segment
     or new.learning_group is distinct from old.learning_group then
    perform public.check_teacher_assignment(new.teacher_id, new.format, new.segment, new.learning_group);
  end if;
  if new.format = 'group' and new.capacity > (public.setting('group_class.max_capacity'))::int then
    perform public.nhw_raise('CAPACITY', 'Kapasitas melebihi batas kebijakan');
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Profil anak tanpa login
-- ---------------------------------------------------------------------------
create table public.child_requests (
  id               uuid primary key default gen_random_uuid(),
  guardian_user_id uuid not null references public.profiles (id) on delete cascade,
  full_name        text not null check (char_length(full_name) between 2 and 120),
  birth_year_month date not null check (extract(day from birth_year_month) = 1),
  learning_group   public.learning_group not null,
  token_hash       text not null,
  child_user_id    uuid references public.profiles (id) on delete set null,
  used_at          timestamptz,
  expires_at       timestamptz not null default now() + interval '1 hour',
  created_at       timestamptz not null default now()
);
create index on public.child_requests (guardian_user_id);
alter table public.child_requests enable row level security;
revoke all on public.child_requests from anon, authenticated;

create or replace function public.rpc_guardian_add_child(p_name text, p_birth_ym text, p_group public.learning_group)
returns table (request_id uuid, token text)
language plpgsql security definer set search_path = public as $$
declare
  v_me public.profiles;
  v_birth date;
  v_age int;
  v_token text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_id uuid;
begin
  select * into v_me from public.profiles where id = auth.uid();
  if not found or v_me.status <> 'active' or v_me.account_type not in ('adult', 'guardian')
     or coalesce(public.age_years(v_me.birth_year_month), 0) < 18 then
    perform public.nhw_raise('GUARDIAN_ADULT', 'Profil anak hanya dapat ditambahkan oleh orang tua/wali dewasa dengan akun aktif');
  end if;
  if coalesce(trim(p_name), '') = '' or char_length(trim(p_name)) < 2 then
    perform public.nhw_raise('BAD_INPUT', 'Nama anak wajib diisi');
  end if;
  if p_birth_ym !~ '^\d{4}-\d{2}$' then perform public.nhw_raise('BAD_INPUT', 'Format tahun-bulan lahir tidak valid'); end if;
  v_birth := to_date(p_birth_ym || '-01', 'YYYY-MM-DD');
  v_age := public.age_years(v_birth);
  if v_age < (public.setting('segment.child_min_age'))::int or v_age >= 13 then
    perform public.nhw_raise('AGE_RANGE', 'Profil anak untuk usia ' || (public.setting('segment.child_min_age'))::text
                             || '–12 tahun. Remaja 13–17 didaftarkan dengan undangan email');
  end if;
  if (select count(*) from public.guardian_links g join public.profiles p on p.id = g.minor_user_id
       where g.guardian_user_id = v_me.id and g.status = 'active' and p.account_type = 'child') >= 10 then
    perform public.nhw_raise('LIMIT', 'Maksimal 10 profil anak');
  end if;
  insert into public.child_requests (guardian_user_id, full_name, birth_year_month, learning_group, token_hash)
  values (v_me.id, trim(p_name), v_birth, p_group, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'))
  returning id into v_id;
  insert into public.user_roles (user_id, role) values (v_me.id, 'guardian') on conflict do nothing;
  return query select v_id, v_token;
end $$;

-- Pendaftaran: cabang flow=child (hanya via permintaan sah), lainnya tetap seperti 0007.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  meta   jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_flow text  := coalesce(meta->>'flow', 'adult');
  v_birth date;
  v_age  int;
  v_group public.learning_group;
  v_name text := coalesce(nullif(trim(meta->>'full_name'), ''), nullif(trim(meta->>'name'), ''), split_part(new.email, '@', 1));
  v_inv  public.minor_invites;
  v_req  public.child_requests;
  v_consent uuid;
begin
  if v_flow = 'child' then
    select * into v_req from public.child_requests
     where id = nullif(meta->>'child_request_id', '')::uuid and used_at is null and expires_at > now()
       and token_hash = encode(sha256(convert_to(coalesce(meta->>'token', ''), 'UTF8')), 'hex')
     for update;
    if not found then perform public.nhw_raise('INVITE_INVALID', 'Permintaan profil anak tidak valid'); end if;

    insert into public.profiles (id, full_name, email, birth_year_month, account_type, learning_group, status, timezone)
    select new.id, v_req.full_name, new.email, v_req.birth_year_month, 'child', v_req.learning_group, 'active', g.timezone
      from public.profiles g where g.id = v_req.guardian_user_id;
    insert into public.user_roles (user_id, role) values (new.id, 'learner');
    insert into public.consent_records (subject_user_id, granted_by_user_id, kind, document_version, method, granted)
    values (new.id, v_req.guardian_user_id, 'guardian_consent',
            coalesce((select max(version) from public.policy_documents where kind = 'guardian_consent'), '2026-11'), 'web_checkbox', true)
    returning id into v_consent;
    insert into public.guardian_links (guardian_user_id, minor_user_id, relationship, status, consent_record_id, activated_at)
    values (v_req.guardian_user_id, new.id, 'orang tua', 'active', v_consent, now());
    update public.child_requests set used_at = now(), child_user_id = new.id where id = v_req.id;
    insert into public.notification_preferences (user_id) values (new.id);
    insert into public.learning_events (user_id, event) values (new.id, 'SIGNED_UP');
    return new;
  end if;

  if meta ? 'birth_ym' and (meta->>'birth_ym') ~ '^\d{4}-\d{2}$' then
    v_birth := to_date(meta->>'birth_ym' || '-01', 'YYYY-MM-DD');
  end if;
  if meta ? 'learning_group' and meta->>'learning_group' in ('ikhwan', 'akhwat') then
    v_group := (meta->>'learning_group')::public.learning_group;
  end if;
  v_age := public.age_years(v_birth);

  if char_length(v_name) < 2 then v_name := 'Pengguna'; end if;

  -- FR-ACC-02: <13 tidak mendaftar sendiri (anak didaftarkan orang tua)
  if v_age is not null and v_age < 13 then
    perform public.nhw_raise('UNDER_13', 'Anak di bawah 13 tahun didaftarkan oleh orang tua melalui akun orang tua');
  end if;

  if v_flow = 'minor_invite' then
    select * into v_inv from public.minor_invites
     where id = (meta->>'minor_invite_id')::uuid and lower(email) = lower(new.email) and accepted_at is null;
    if not found then perform public.nhw_raise('INVITE_INVALID', 'Undangan tidak valid'); end if;

    insert into public.profiles (id, full_name, email, birth_year_month, account_type, learning_group, status)
    values (new.id, v_inv.full_name, new.email, v_inv.birth_year_month, 'minor', v_inv.learning_group, 'active');
    insert into public.user_roles (user_id, role) values (new.id, 'learner');

    insert into public.consent_records (subject_user_id, granted_by_user_id, kind, document_version, method, granted)
    values (new.id, v_inv.guardian_user_id, 'guardian_consent', v_inv.consent_version, 'web_checkbox', true)
    returning id into v_consent;

    insert into public.guardian_links (guardian_user_id, minor_user_id, status, consent_record_id, activated_at)
    values (v_inv.guardian_user_id, new.id, 'active', v_consent, now());

    update public.minor_invites set minor_user_id = new.id, accepted_at = now() where id = v_inv.id;
  else
    insert into public.profiles (id, full_name, email, birth_year_month, account_type, learning_group, status)
    values (
      new.id, v_name, new.email, v_birth,
      case when v_flow = 'guardian' then 'guardian'::public.account_type
           when v_age is not null and v_age < 18 then 'minor'::public.account_type
           else 'adult'::public.account_type end,
      v_group,
      case when v_age is not null and v_age < 18 then 'pending_guardian'::public.account_status else 'active'::public.account_status end
    );
    if v_flow = 'guardian' then
      if v_age is not null and v_age < 18 then perform public.nhw_raise('GUARDIAN_ADULT', 'Wali harus berusia 18 tahun ke atas'); end if;
      insert into public.user_roles (user_id, role) values (new.id, 'guardian');
    else
      insert into public.user_roles (user_id, role) values (new.id, 'learner');
    end if;
  end if;

  insert into public.notification_preferences (user_id) values (new.id);
  insert into public.learning_events (user_id, event) values (new.id, 'SIGNED_UP');
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Notifikasi untuk akun anak → orang tua aktif (anak tidak punya kotak masuk)
-- ---------------------------------------------------------------------------
create or replace function public.notifications_route_child()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_g uuid;
begin
  if (select account_type from public.profiles where id = new.user_id) = 'child' then
    select guardian_user_id into v_g from public.guardian_links
     where minor_user_id = new.user_id and status = 'active' and guardian_user_id is not null
     order by activated_at nulls last limit 1;
    if v_g is null then return null; end if;
    new.payload := new.payload || jsonb_build_object('child_id', new.user_id);
    new.user_id := v_g;
    if new.dedupe_key is not null then new.dedupe_key := new.dedupe_key || ':g'; end if;
  end if;
  return new;
end $$;
create trigger notifications_route_child before insert on public.notifications
  for each row execute function public.notifications_route_child();

-- ---------------------------------------------------------------------------
-- Order: anak & remaja dibayar oleh wali (FR-PAY-05)
-- ---------------------------------------------------------------------------
do $$
declare d text;
begin
  d := pg_get_functiondef('public.rpc_create_order(uuid,uuid,uuid,text)'::regprocedure);
  d := replace(d, 'if v_b.account_type = ''minor'' then', 'if v_b.account_type in (''minor'', ''child'') then');
  d := replace(d, '''Pembayaran untuk peserta remaja dilakukan oleh wali''', '''Pembayaran untuk peserta anak/remaja dilakukan oleh orang tua/wali''');
  execute d;
end $$;

-- ---------------------------------------------------------------------------
-- Link sesi: orang tua boleh membuka sesi anaknya (anak tidak login)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_get_join_url(p_session uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_s public.sessions;
  v_url text;
  v_staff boolean;
  v_for uuid;
begin
  select * into v_s from public.sessions where id = p_session;
  if not found or v_s.status = 'cancelled' then perform public.nhw_raise('NOT_FOUND', 'Sesi tidak tersedia'); end if;
  v_staff := v_s.teacher_id = auth.uid() or public.is_ops() or public.supervises_class(v_s.class_id);
  if not v_staff then
    if public.is_class_member(v_s.class_id) and public.account_active() then
      v_for := auth.uid();
    else
      select m.user_id into v_for from public.class_members m
       where m.class_id = v_s.class_id and m.status in ('active', 'completed')
         and public.is_guardian_of(m.user_id) and public.account_active(m.user_id)
       limit 1;
    end if;
    if v_for is null then perform public.nhw_raise('FORBIDDEN', 'Anda tidak terdaftar di sesi ini'); end if;
    if now() < v_s.start_at - make_interval(mins => (public.setting('live.join_window_minutes'))::int) then
      perform public.nhw_raise('TOO_EARLY', 'Tombol Masuk Kelas aktif 15 menit sebelum sesi');
    end if;
    if now() > v_s.end_at then perform public.nhw_raise('ENDED', 'Sesi telah berakhir'); end if;
  end if;
  select coalesce(case when v_staff and v_s.teacher_id = auth.uid() then host_url end, join_url) into v_url
    from public.session_meeting_links where session_id = p_session;
  if v_url is null then perform public.nhw_raise('NO_LINK', 'Link sesi belum tersedia. Hubungi admin'); end if;
  perform public.log_audit('LIVE_LINK_ACCESSED', 'sessions', p_session::text, coalesce(v_for, auth.uid()), '{}'::jsonb);
  return v_url;
end $$;

-- ---------------------------------------------------------------------------
-- Hak akses
-- ---------------------------------------------------------------------------
revoke execute on function public.learner_segment(uuid) from public, anon;
revoke execute on function public.notifications_route_child() from public, anon, authenticated;
revoke execute on function public.rpc_guardian_add_child(text, text, public.learning_group) from public, anon;
grant execute on function public.rpc_guardian_add_child(text, text, public.learning_group) to authenticated;
grant execute on function public.learner_segment(uuid) to authenticated;
