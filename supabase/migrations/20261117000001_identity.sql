-- =============================================================================
-- Nahwa Institute LMS — 0001 Identitas, Peran, Wali, Persetujuan, Audit
-- PRD v2 §4, §9.1, §9.7, §10, §11, §12
-- =============================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.account_type   as enum ('adult', 'minor', 'guardian', 'staff');
create type public.learning_group as enum ('ikhwan', 'akhwat');
create type public.account_status as enum ('pending_guardian', 'active', 'suspended', 'deactivated');
create type public.app_role as enum (
  'learner', 'guardian', 'teacher', 'musyrif', 'content_reviewer',
  'admin', 'finance', 'privacy_admin', 'super_admin'
);
create type public.consent_kind as enum (
  'privacy_notice', 'terms', 'guardian_consent', 'marketing', 'teen_recording_share', 'session_recording'
);

-- ---------------------------------------------------------------------------
-- Profiles (1:1 with auth.users). PRD menyebut tabel `users`; di Supabase
-- identitas autentikasi berada di auth.users, profil aplikasi di sini.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                uuid primary key references auth.users (id) on delete cascade,
  full_name         text not null check (char_length(full_name) between 2 and 120),
  email             text,
  phone             text,                         -- WhatsApp, E.164
  phone_verified_at timestamptz,
  birth_year_month  date,                         -- selalu tanggal 1; bukan tanggal lahir lengkap (§12.1)
  account_type      public.account_type not null default 'adult',
  learning_group    public.learning_group,
  timezone          text not null default 'Asia/Jakarta',
  status            public.account_status not null default 'active',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint birth_is_first_of_month check (birth_year_month is null or extract(day from birth_year_month) = 1)
);
create index on public.profiles (account_type);
create index on public.profiles (status);

comment on column public.profiles.learning_group is
  'Pengecualian data minimization yang disengaja (§5.5): hanya untuk penugasan pengajar & kelas.';

create table public.user_roles (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  role       public.app_role not null,
  granted_by uuid references public.profiles (id),
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

-- Usia dalam tahun penuh dari tahun-bulan lahir (pembulatan konservatif: dianggap lahir di akhir bulan).
create or replace function public.age_years(p_birth date, p_at date default current_date)
returns int language sql stable as $$
  select case when p_birth is null then null
              else extract(year from age(p_at, (p_birth + interval '1 month' - interval '1 day')::date))::int end
$$;

-- ---------------------------------------------------------------------------
-- Privasi & persetujuan berversi (§12.2)
-- ---------------------------------------------------------------------------
create table public.policy_documents (
  id           uuid primary key default gen_random_uuid(),
  kind         public.consent_kind not null,
  version      text not null,
  title        text not null,
  body_md      text not null,
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  unique (kind, version)
);

create table public.consent_records (
  id                 uuid primary key default gen_random_uuid(),
  subject_user_id    uuid not null references public.profiles (id) on delete cascade, -- data siapa
  granted_by_user_id uuid not null references public.profiles (id),                    -- siapa yang memberi (wali untuk remaja)
  kind               public.consent_kind not null,
  document_id        uuid references public.policy_documents (id),
  document_version   text not null,
  method             text not null,     -- 'web_checkbox', 'email_link', 'whatsapp_link', 'admin_recorded'
  granted            boolean not null,  -- false = pencabutan
  ip_hash            text,
  user_agent         text,
  created_at         timestamptz not null default now()
);
create index on public.consent_records (subject_user_id, kind, created_at desc);

-- Status persetujuan terkini per subjek & jenis.
create view public.current_consents with (security_invoker = true) as
select distinct on (subject_user_id, kind)
  subject_user_id, kind, granted, document_version, granted_by_user_id, created_at
from public.consent_records
order by subject_user_id, kind, created_at desc;

-- ---------------------------------------------------------------------------
-- Wali (§4.3, §6.3, FR-ACC-03..05)
-- ---------------------------------------------------------------------------
create type public.guardian_link_status as enum ('pending', 'active', 'revoked');

create table public.guardian_links (
  id                uuid primary key default gen_random_uuid(),
  guardian_user_id  uuid references public.profiles (id) on delete cascade,
  minor_user_id     uuid not null references public.profiles (id) on delete cascade,
  relationship      text not null default 'orang_tua',
  status            public.guardian_link_status not null default 'pending',
  consent_record_id uuid references public.consent_records (id),
  invite_email      text,                 -- alur remaja daftar sendiri: email wali yang diundang
  invite_phone      text,
  invite_token_hash text unique,
  invite_expires_at timestamptz,
  created_at        timestamptz not null default now(),
  activated_at      timestamptz,
  revoked_at        timestamptz,
  constraint active_requires_consent check (status <> 'active' or (consent_record_id is not null and guardian_user_id is not null))
);
create unique index guardian_links_unique_active on public.guardian_links (guardian_user_id, minor_user_id) where status <> 'revoked';
create index on public.guardian_links (minor_user_id) where status = 'active';

-- Undangan login untuk remaja yang profilnya dibuat wali.
create table public.minor_invites (
  id               uuid primary key default gen_random_uuid(),
  guardian_user_id uuid not null references public.profiles (id) on delete cascade,
  full_name        text not null,
  birth_year_month date not null,
  learning_group   public.learning_group not null,
  email            text not null,
  consent_version  text not null,       -- versi dokumen persetujuan wali yang disetujui saat membuat profil
  minor_user_id    uuid references public.profiles (id),
  created_at       timestamptz not null default now(),
  accepted_at      timestamptz
);

-- OTP WhatsApp untuk verifikasi nomor wali (§11.4). Hanya hash yang disimpan.
create table public.phone_verifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  phone       text not null,
  code_hash   text not null,
  attempts    int not null default 0,
  expires_at  timestamptz not null,
  verified_at timestamptz,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Audit log append-only (§10, §12.2). Tidak dapat diubah/dihapus via aplikasi.
-- ---------------------------------------------------------------------------
create table public.audit_events (
  id          bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id    uuid,                     -- null = sistem
  action      text not null,            -- mis. LIVE_LINK_ACCESSED, REFUND_APPROVED
  entity      text,
  entity_id   text,
  subject_id  uuid,                     -- pengguna yang datanya terdampak
  metadata    jsonb not null default '{}'::jsonb,
  ip_hash     text
);
create index on public.audit_events (occurred_at desc);
create index on public.audit_events (action, occurred_at desc);
create index on public.audit_events (subject_id, occurred_at desc);

create or replace function public.audit_events_immutable()
returns trigger language plpgsql as $$
begin
  raise exception 'audit_events bersifat append-only' using errcode = '42501';
end $$;

create trigger audit_events_no_update before update or delete or truncate on public.audit_events
  for each statement execute function public.audit_events_immutable();

-- Satu-satunya jalur tulis audit dari aplikasi.
create or replace function public.log_audit(
  p_action text, p_entity text default null, p_entity_id text default null,
  p_subject uuid default null, p_metadata jsonb default '{}'::jsonb
) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_events (actor_id, action, entity, entity_id, subject_id, metadata)
  values (auth.uid(), p_action, p_entity, p_entity_id, p_subject, coalesce(p_metadata, '{}'::jsonb));
end $$;

-- ---------------------------------------------------------------------------
-- Konfigurasi kebijakan (FR-ADM-05). Nilai default PRD; dapat diubah admin.
-- ---------------------------------------------------------------------------
create table public.policy_settings (
  key         text primary key,
  value       jsonb not null,
  description text,
  updated_by  uuid references public.profiles (id),
  updated_at  timestamptz not null default now()
);

insert into public.policy_settings (key, value, description) values
  ('group_class.min_quota',          '5',    'Minimum peserta untuk membuka kelas (§5.3)'),
  ('group_class.max_capacity',       '10',   'Batas keras kapasitas kelas (§5.3)'),
  ('group_class.quota_deadline_days','3',    'H-n sebelum sesi pertama untuk pemenuhan kuota'),
  ('group_class.not_met_action',     '"notify_admin"', 'Tindakan saat NOT_MET: notify_admin | auto_refund'),
  ('private.cancel_free_hours',      '12',   'Batas jam pembatalan gratis privat (§5.4)'),
  ('private.default_credit_validity_days', '90', 'Masa berlaku kredit privat'),
  ('recitation.max_seconds',         '300',  'Durasi maksimum setoran (FR-STR-02)'),
  ('recitation.review_sla_hours',    '48',   'SLA koreksi setoran (FR-STR-08)'),
  ('placement.review_sla_hours',     '48',   'SLA penilaian tes penempatan (§5.6)'),
  ('placement.retake_days',          '30',   'Jeda ulang tes penempatan (FR-PLC-04)'),
  ('live.join_window_minutes',       '15',   'Tombol Masuk Kelas aktif n menit sebelum sesi (FR-LIVE-03)'),
  ('payment.seat_hold_minutes',      '30',   'Kursi ditahan selama pembayaran pending (FR-PAY-06)'),
  ('progress.weights',               '{"attendance":0.4,"recitation":0.4,"lesson":0.2}', 'Bobot Keterlibatan (§8.2)'),
  ('progress.pass_rules',            '{"attendance_min":0.75,"recitation_min":0.8,"competency_min":3}', 'Aturan kelulusan level (§8.3)'),
  ('assignment.same_gender_private', 'true', 'Pengajar sesama jenis untuk privat (§5.5)'),
  ('assignment.same_gender_minor',   'true', 'Pengajar sesama jenis untuk semua kelas remaja (§5.5)'),
  ('assignment.same_gender_adult_group', 'true', 'Kelas dewasa kelompok mengikuti kebijakan lembaga (§5.5, O8)'),
  ('retention.recitation_adult_days','90',   'Rekaman setoran dewasa: level selesai + n hari (§12.3)'),
  ('retention.recitation_minor_days','30',   'Rekaman setoran remaja: level selesai + n hari (§12.3)'),
  ('guardian.can_hear_recitations',  '"teen_consent"', 'O6: never | teen_consent | always');

create or replace function public.setting(p_key text)
returns jsonb language sql stable security definer set search_path = public as $$
  select value from public.policy_settings where key = p_key
$$;

-- ---------------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
