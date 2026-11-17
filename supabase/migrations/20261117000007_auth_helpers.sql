-- =============================================================================
-- 0007 Helper otorisasi, pendaftaran (age gate), alur wali
-- PRD §6.3, §10, §11.4, FR-ACC-02..05, FR-GRD-01
-- Konvensi error: pesan diawali 'NHW_<KODE>:' agar aplikasi dapat memetakan pesan ramah.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Helper peran & relasi (security definer agar dapat dipakai di RLS tanpa rekursi)
-- ---------------------------------------------------------------------------
create or replace function public.has_role(p_role public.app_role, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = p_user and role = p_role)
      or (p_role <> 'super_admin' and exists (select 1 from public.user_roles where user_id = p_user and role = 'super_admin')
          and p_role in ('admin'))
$$;

create or replace function public.has_any_role(p_roles public.app_role[], p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = p_user and role = any (p_roles))
      or ('admin' = any (p_roles) and exists (select 1 from public.user_roles where user_id = p_user and role = 'super_admin'))
$$;

create or replace function public.is_staff(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_any_role(array['teacher','musyrif','content_reviewer','admin','finance','privacy_admin','super_admin']::public.app_role[], p_user)
$$;

create or replace function public.is_ops(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_any_role(array['admin','super_admin']::public.app_role[], p_user)
$$;

create or replace function public.account_active(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles
                 where id = p_user and status = 'active' and birth_year_month is not null and learning_group is not null)
$$;

create or replace function public.is_guardian_of(p_minor uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.guardian_links
                 where minor_user_id = p_minor and guardian_user_id = p_user and status = 'active')
$$;

create or replace function public.is_class_member(p_class uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.class_members
                 where class_id = p_class and user_id = p_user and status in ('active', 'completed'))
$$;

create or replace function public.is_class_teacher(p_class uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.classes where id = p_class and teacher_id = p_user)
      or exists (select 1 from public.sessions where class_id = p_class and teacher_id = p_user and status <> 'cancelled')
$$;

create or replace function public.supervises_teacher(p_teacher uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role('super_admin', p_user)
      or exists (select 1 from public.teacher_profiles where user_id = p_teacher and supervisor_id = p_user
                 and public.has_role('musyrif', p_user))
$$;

create or replace function public.supervises_class(p_class uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.classes c where c.id = p_class and public.supervises_teacher(c.teacher_id, p_user))
$$;

-- Pengajar mengajar peserta ini (di kelas aktif mana pun)?
create or replace function public.teaches_learner(p_learner uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.class_members m
    where m.user_id = p_learner and m.status in ('active', 'completed')
      and public.is_class_teacher(m.class_id, p_user))
$$;

create or replace function public.supervises_learner(p_learner uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.class_members m
    where m.user_id = p_learner and m.status in ('active', 'completed')
      and public.supervises_class(m.class_id, p_user))
$$;

-- Boleh bertindak atas nama peserta (diri sendiri yang aktif, atau wali aktif).
create or replace function public.can_act_for(p_learner uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select (p_learner = p_user and public.account_active(p_user))
      or (public.is_guardian_of(p_learner, p_user) and public.account_active(p_learner))
$$;

create or replace function public.nhw_raise(p_code text, p_msg text)
returns void language plpgsql as $$
begin
  raise exception 'NHW_%: %', p_code, p_msg using errcode = 'P0001';
end $$;

-- ---------------------------------------------------------------------------
-- Pendaftaran: buat profil dari auth.users + age gate di level database
-- raw_user_meta_data: full_name, birth_ym ('YYYY-MM'), learning_group, flow (adult|teen|guardian|minor_invite), minor_invite_id
-- ---------------------------------------------------------------------------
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
  v_consent uuid;
begin
  if meta ? 'birth_ym' and (meta->>'birth_ym') ~ '^\d{4}-\d{2}$' then
    v_birth := to_date(meta->>'birth_ym' || '-01', 'YYYY-MM-DD');
  end if;
  if meta ? 'learning_group' and meta->>'learning_group' in ('ikhwan', 'akhwat') then
    v_group := (meta->>'learning_group')::public.learning_group;
  end if;
  v_age := public.age_years(v_birth);

  if char_length(v_name) < 2 then v_name := 'Pengguna'; end if;

  -- FR-ACC-02: <13 ditolak
  if v_age is not null and v_age < 13 then
    perform public.nhw_raise('UNDER_13', 'Layanan ini untuk usia 13 tahun ke atas');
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

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Sinkron email bila diubah di auth.
create or replace function public.handle_user_email_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end $$;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row execute function public.handle_user_email_change();

-- ---------------------------------------------------------------------------
-- Onboarding (mis. setelah Google Sign-In tanpa tahun lahir)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_complete_onboarding(
  p_full_name text, p_birth_ym text, p_learning_group public.learning_group,
  p_timezone text default 'Asia/Jakarta', p_phone text default null, p_as_guardian boolean default false
) returns public.account_status
language plpgsql security definer set search_path = public as $$
declare
  v_p public.profiles;
  v_birth date;
  v_age int;
  v_status public.account_status;
begin
  select * into v_p from public.profiles where id = auth.uid() for update;
  if not found then perform public.nhw_raise('NO_PROFILE', 'Profil tidak ditemukan'); end if;
  if p_birth_ym !~ '^\d{4}-\d{2}$' then perform public.nhw_raise('BAD_INPUT', 'Format tahun-bulan lahir tidak valid'); end if;
  v_birth := to_date(p_birth_ym || '-01', 'YYYY-MM-DD');
  -- tahun lahir tidak dapat diubah sendiri setelah ditetapkan (cegah lolos age gate)
  if v_p.birth_year_month is not null and v_p.birth_year_month <> v_birth then
    perform public.nhw_raise('BIRTH_LOCKED', 'Tahun & bulan lahir hanya dapat dikoreksi melalui Pusat Privasi');
  end if;
  v_age := public.age_years(v_birth);
  if v_age < 13 then perform public.nhw_raise('UNDER_13', 'Layanan ini untuk usia 13 tahun ke atas'); end if;
  if p_as_guardian and v_age < 18 then perform public.nhw_raise('GUARDIAN_ADULT', 'Wali harus berusia 18 tahun ke atas'); end if;

  v_status := case when v_age < 18 and v_p.account_type <> 'minor' then 'pending_guardian'
                   when v_age < 18 then v_p.status
                   else v_p.status end;
  if v_age < 18 and not exists (select 1 from public.guardian_links where minor_user_id = v_p.id and status = 'active') then
    v_status := 'pending_guardian';
  end if;

  update public.profiles set
    full_name = p_full_name, birth_year_month = v_birth, learning_group = p_learning_group,
    timezone = coalesce(p_timezone, timezone), phone = coalesce(p_phone, phone),
    account_type = case when v_age < 18 then 'minor' when p_as_guardian then 'guardian' else account_type end,
    status = v_status
  where id = v_p.id;

  if p_as_guardian then
    insert into public.user_roles (user_id, role) values (v_p.id, 'guardian') on conflict do nothing;
  end if;
  return v_status;
end $$;

-- ---------------------------------------------------------------------------
-- Persetujuan & acknowledgement berversi
-- ---------------------------------------------------------------------------
create or replace function public.rpc_record_consent(
  p_kind public.consent_kind, p_version text, p_granted boolean, p_subject uuid default null, p_method text default 'web_checkbox'
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_subject uuid := coalesce(p_subject, auth.uid());
  v_id uuid;
begin
  if v_subject <> auth.uid() and not public.is_guardian_of(v_subject) then
    perform public.nhw_raise('FORBIDDEN', 'Tidak berwenang');
  end if;
  if p_kind = 'guardian_consent' then
    perform public.nhw_raise('FORBIDDEN', 'Persetujuan wali dicatat melalui alur wali');
  end if;
  insert into public.consent_records (subject_user_id, granted_by_user_id, kind, document_id, document_version, method, granted)
  values (v_subject, auth.uid(), p_kind,
          (select id from public.policy_documents where kind = p_kind and version = p_version), p_version, p_method, p_granted)
  returning id into v_id;
  perform public.log_audit(case when p_granted then 'CONSENT_GRANTED' else 'CONSENT_WITHDRAWN' end,
                           'consent_records', v_id::text, v_subject, jsonb_build_object('kind', p_kind, 'version', p_version));
  if p_kind = 'marketing' then
    update public.notification_preferences set marketing_opt_in = p_granted, updated_at = now() where user_id = v_subject;
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Alur wali
-- ---------------------------------------------------------------------------

-- Dipanggil server (service role) setelah remaja mendaftar sendiri. Mengembalikan token mentah
-- untuk dikirim ke email/WhatsApp wali; hanya hash yang disimpan.
create or replace function public.svc_request_guardian_consent(p_minor uuid, p_guardian_email text, p_guardian_phone text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not exists (select 1 from public.profiles where id = p_minor and account_type = 'minor' and status = 'pending_guardian') then
    perform public.nhw_raise('NOT_PENDING', 'Akun tidak menunggu persetujuan wali');
  end if;
  update public.guardian_links set status = 'revoked', revoked_at = now()
   where minor_user_id = p_minor and status = 'pending';
  insert into public.guardian_links (minor_user_id, status, invite_email, invite_phone, invite_token_hash, invite_expires_at)
  values (p_minor, 'pending', lower(trim(p_guardian_email)), p_guardian_phone,
          encode(extensions.digest(v_token, 'sha256'), 'hex'), now() + interval '7 days');
  return v_token;
end $$;

-- Wali (sudah login, email cocok, WhatsApp terverifikasi) menyetujui.
create or replace function public.rpc_guardian_approve(p_token text, p_document_version text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_link public.guardian_links;
  v_g public.profiles;
  v_consent uuid;
begin
  select * into v_g from public.profiles where id = auth.uid();
  if v_g.id is null or public.age_years(v_g.birth_year_month) < 18 or v_g.birth_year_month is null then
    perform public.nhw_raise('GUARDIAN_ADULT', 'Wali harus akun dewasa yang sudah melengkapi profil');
  end if;
  if v_g.phone_verified_at is null then
    perform public.nhw_raise('PHONE_UNVERIFIED', 'Verifikasi nomor WhatsApp wali terlebih dahulu');
  end if;
  select * into v_link from public.guardian_links
   where invite_token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and status = 'pending' for update;
  if not found or v_link.invite_expires_at < now() then
    perform public.nhw_raise('TOKEN_INVALID', 'Tautan persetujuan tidak valid atau kedaluwarsa');
  end if;
  if lower(v_g.email) <> v_link.invite_email then
    perform public.nhw_raise('EMAIL_MISMATCH', 'Masuk dengan email wali yang diundang');
  end if;
  if v_link.minor_user_id = v_g.id then perform public.nhw_raise('FORBIDDEN', 'Tidak dapat menyetujui akun sendiri'); end if;

  insert into public.consent_records (subject_user_id, granted_by_user_id, kind, document_id, document_version, method, granted)
  values (v_link.minor_user_id, v_g.id, 'guardian_consent',
          (select id from public.policy_documents where kind = 'guardian_consent' and version = p_document_version),
          p_document_version, 'email_link', true)
  returning id into v_consent;

  update public.guardian_links set guardian_user_id = v_g.id, status = 'active', consent_record_id = v_consent,
         activated_at = now(), invite_token_hash = null
   where id = v_link.id;
  update public.profiles set status = 'active' where id = v_link.minor_user_id and status = 'pending_guardian';
  insert into public.user_roles (user_id, role) values (v_g.id, 'guardian') on conflict do nothing;

  perform public.log_audit('GUARDIAN_CONSENT_GRANTED', 'guardian_links', v_link.id::text, v_link.minor_user_id,
                           jsonb_build_object('version', p_document_version));
  return v_link.minor_user_id;
end $$;

-- Wali membuat profil remaja → server mengirim undangan login (FR-ACC-03, §6.3).
create or replace function public.rpc_guardian_create_minor_invite(
  p_full_name text, p_birth_ym text, p_learning_group public.learning_group, p_email text, p_consent_version text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_g public.profiles;
  v_birth date;
  v_age int;
  v_id uuid;
begin
  select * into v_g from public.profiles where id = auth.uid();
  if not public.has_role('guardian') then perform public.nhw_raise('FORBIDDEN', 'Hanya akun wali'); end if;
  if v_g.phone_verified_at is null then perform public.nhw_raise('PHONE_UNVERIFIED', 'Verifikasi nomor WhatsApp wali terlebih dahulu'); end if;
  if p_birth_ym !~ '^\d{4}-\d{2}$' then perform public.nhw_raise('BAD_INPUT', 'Format tahun-bulan lahir tidak valid'); end if;
  v_birth := to_date(p_birth_ym || '-01', 'YYYY-MM-DD');
  v_age := public.age_years(v_birth);
  if v_age < 13 then perform public.nhw_raise('UNDER_13', 'Layanan ini untuk usia 13 tahun ke atas'); end if;
  if v_age >= 18 then perform public.nhw_raise('NOT_MINOR', 'Peserta 18+ mendaftar dengan akun dewasa sendiri'); end if;
  if exists (select 1 from auth.users where lower(email) = lower(p_email)) then
    perform public.nhw_raise('EMAIL_TAKEN', 'Email sudah terdaftar. Jika remaja sudah punya akun, minta ia mengirim permintaan persetujuan dari akunnya');
  end if;
  insert into public.minor_invites (guardian_user_id, full_name, birth_year_month, learning_group, email, consent_version)
  values (v_g.id, p_full_name, v_birth, p_learning_group, lower(trim(p_email)), p_consent_version)
  returning id into v_id;
  perform public.log_audit('MINOR_PROFILE_CREATED', 'minor_invites', v_id::text, null, jsonb_build_object('consent_version', p_consent_version));
  return v_id;
end $$;

-- Pencabutan persetujuan oleh wali (FR-GRD-01): akun remaja kembali tertahan.
create or replace function public.rpc_guardian_revoke(p_minor uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_link uuid;
begin
  select id into v_link from public.guardian_links
   where minor_user_id = p_minor and guardian_user_id = auth.uid() and status = 'active' for update;
  if not found then perform public.nhw_raise('FORBIDDEN', 'Tidak berwenang'); end if;
  update public.guardian_links set status = 'revoked', revoked_at = now() where id = v_link;
  insert into public.consent_records (subject_user_id, granted_by_user_id, kind, document_version, method, granted)
  values (p_minor, auth.uid(), 'guardian_consent', 'revocation', 'web_checkbox', false);
  if not exists (select 1 from public.guardian_links where minor_user_id = p_minor and status = 'active') then
    update public.profiles set status = 'pending_guardian' where id = p_minor;
  end if;
  perform public.log_audit('GUARDIAN_CONSENT_REVOKED', 'guardian_links', v_link::text, p_minor, jsonb_build_object('reason', p_reason));
end $$;

-- ---------------------------------------------------------------------------
-- OTP WhatsApp (service role saja; kode mentah tidak pernah melewati klien)
-- ---------------------------------------------------------------------------
create or replace function public.svc_start_phone_verification(p_user uuid, p_phone text)
returns text language plpgsql security definer set search_path = public as $$
declare v_code text := lpad((floor(random() * 1000000))::int::text, 6, '0');
begin
  if p_phone !~ '^\+[1-9]\d{7,14}$' then perform public.nhw_raise('BAD_PHONE', 'Nomor harus format internasional, mis. +62812...'); end if;
  if (select count(*) from public.phone_verifications where user_id = p_user and created_at > now() - interval '1 hour') >= 5 then
    perform public.nhw_raise('RATE_LIMIT', 'Terlalu banyak permintaan kode. Coba lagi nanti');
  end if;
  insert into public.phone_verifications (user_id, phone, code_hash, expires_at)
  values (p_user, p_phone, encode(extensions.digest(p_user::text || ':' || v_code, 'sha256'), 'hex'), now() + interval '10 minutes');
  return v_code;
end $$;

create or replace function public.rpc_verify_phone(p_code text)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_row public.phone_verifications;
begin
  select * into v_row from public.phone_verifications
   where user_id = auth.uid() and verified_at is null and expires_at > now()
   order by created_at desc limit 1 for update;
  if not found then perform public.nhw_raise('OTP_INVALID', 'Kode tidak valid atau kedaluwarsa'); end if;
  if v_row.attempts >= 5 then perform public.nhw_raise('OTP_LOCKED', 'Terlalu banyak percobaan. Minta kode baru'); end if;
  if v_row.code_hash <> encode(extensions.digest(auth.uid()::text || ':' || p_code, 'sha256'), 'hex') then
    update public.phone_verifications set attempts = attempts + 1 where id = v_row.id;
    return false;
  end if;
  update public.phone_verifications set verified_at = now() where id = v_row.id;
  update public.profiles set phone = v_row.phone, phone_verified_at = now() where id = auth.uid();
  return true;
end $$;
