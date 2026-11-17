-- =============================================================================
-- 0003 Pengajar, Kelas, Sesi, Presensi, Ketersediaan — PRD §5.3–5.5, §7.4–7.6, §7.14, §7.16, §9.3
-- =============================================================================

create type public.teacher_status as enum ('candidate', 'training', 'active', 'on_leave', 'inactive');
create type public.class_format   as enum ('group', 'private');
create type public.segment        as enum ('minor', 'adult');
create type public.class_status   as enum ('draft', 'open', 'confirmed', 'running', 'completed', 'not_met', 'cancelled');
create type public.member_status  as enum ('held', 'active', 'waitlisted', 'transferred', 'withdrawn', 'completed');
create type public.session_status as enum ('scheduled', 'completed', 'cancelled');
create type public.attendance_status as enum ('present', 'late', 'excused', 'absent');

-- ---------------------------------------------------------------------------
-- Pengajar (FR-TA-02, FR-TCH-07, §11.3)
-- ---------------------------------------------------------------------------
create table public.teacher_profiles (
  user_id               uuid primary key references public.profiles (id) on delete cascade,
  display_name          text not null,
  bio                   text,
  method_sanad          text,
  photo_path            text,
  status                public.teacher_status not null default 'candidate',
  supervisor_id         uuid references public.profiles (id),          -- musyrif
  can_teach_minors      boolean not null default false,               -- lulus pelatihan safeguarding
  safeguarding_trained_at timestamptz,
  profile_verified_at   timestamptz,                                  -- diverifikasi admin sebelum tampil publik
  profile_verified_by   uuid references public.profiles (id),
  max_sessions_per_day  int not null default 6,
  levels_taught         int[] not null default '{}',
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint minor_requires_training check (not can_teach_minors or safeguarding_trained_at is not null)
);
create trigger teacher_profiles_touch before update on public.teacher_profiles for each row execute function public.touch_updated_at();

create table public.teacher_certifications (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null references public.teacher_profiles (user_id) on delete cascade,
  title       text not null,
  issuer      text,
  issued_on   date,
  verified_by uuid references public.profiles (id),
  verified_at timestamptz
);

-- Kontrak, kode etik, pernyataan safeguarding berversi (FR-TA-04/05)
create table public.teacher_agreements (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null references public.teacher_profiles (user_id) on delete cascade,
  kind        text not null,   -- contract | code_of_conduct | safeguarding | content_ownership
  version     text not null,
  signed_at   timestamptz not null default now(),
  unique (teacher_id, kind, version)
);

create table public.teacher_availability (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null references public.teacher_profiles (user_id) on delete cascade,
  weekday     int not null check (weekday between 0 and 6),   -- 0 = Minggu, zona waktu pengajar
  start_time  time not null,
  end_time    time not null,
  timezone    text not null default 'Asia/Jakarta',
  check (end_time > start_time)
);

create table public.teacher_time_off (
  id         uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teacher_profiles (user_id) on delete cascade,
  period     tstzrange not null,
  reason     text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Kelas (kelompok & privat). Privat dimodelkan sebagai kelas kapasitas 1
-- sehingga materi, setoran, presensi, dan honor memakai jalur yang sama.
-- ---------------------------------------------------------------------------
create table public.classes (
  id                 uuid primary key default gen_random_uuid(),
  code               text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  title              text not null,
  level_id           uuid not null references public.levels (id),
  format             public.class_format not null,
  segment            public.segment not null,
  learning_group     public.learning_group not null,
  teacher_id         uuid not null references public.teacher_profiles (user_id),
  capacity           int not null,
  min_quota          int not null,
  status             public.class_status not null default 'draft',
  curriculum_version int not null default 1,
  schedule           jsonb not null default '[]'::jsonb,   -- [{"weekday":2,"time":"19:30","minutes":90}] zona WIB default
  schedule_timezone  text not null default 'Asia/Jakarta',
  starts_on          date,
  ends_on            date,
  quota_deadline     timestamptz,
  price_product_id   uuid,               -- FK setelah tabel products
  status_reason      text,
  created_by         uuid references public.profiles (id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  -- §5.3 batas keras 10; privat selalu 1
  constraint capacity_rules check (
    (format = 'group'   and capacity between 1 and 10 and min_quota between 1 and capacity) or
    (format = 'private' and capacity = 1 and min_quota = 1)
  ),
  constraint cancel_needs_reason check (status <> 'cancelled' or status_reason is not null)
);
create index on public.classes (status, segment, learning_group);
create index on public.classes (teacher_id);
create trigger classes_touch before update on public.classes for each row execute function public.touch_updated_at();

create table public.class_members (
  id              uuid primary key default gen_random_uuid(),
  class_id        uuid not null references public.classes (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  status          public.member_status not null default 'held',
  hold_expires_at timestamptz,
  order_id        uuid,                 -- FK setelah tabel orders
  enrolled_reason text,                 -- enrollment manual: beasiswa/kompensasi (FR-CLS-06)
  enrolled_by     uuid references public.profiles (id),
  joined_at       timestamptz not null default now(),
  left_at         timestamptz
);
create unique index class_members_one_live on public.class_members (class_id, user_id)
  where status in ('held', 'active', 'waitlisted');
create index on public.class_members (user_id, status);

create table public.waitlist_entries (
  id            uuid primary key default gen_random_uuid(),
  class_id      uuid not null references public.classes (id) on delete cascade,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  offered_at    timestamptz,
  offer_expires_at timestamptz,
  status        text not null default 'waiting',  -- waiting | offered | accepted | expired | removed
  created_at    timestamptz not null default now(),
  unique (class_id, user_id)
);

-- Riwayat pindah kelas & substitusi (FR-CLS-05) dicatat di audit_events.

-- ---------------------------------------------------------------------------
-- Sesi. teacher_id = pengajar efektif (pengganti bila ada). Exclusion
-- constraint mencegah pengajar terjadwal di dua sesi bertumpuk (FR-BKG-05).
-- ---------------------------------------------------------------------------
create table public.sessions (
  id                    uuid primary key default gen_random_uuid(),
  class_id              uuid not null references public.classes (id) on delete cascade,
  teacher_id            uuid not null references public.teacher_profiles (user_id),
  substitute_for        uuid references public.teacher_profiles (user_id),
  start_at              timestamptz not null,
  end_at                timestamptz not null,
  status                public.session_status not null default 'scheduled',
  provider              text not null default 'zoom',
  meeting_ref           text,
  topic                 text,
  notes                 text,          -- catatan sesi pengajar (FR-LIVE-07)
  assignment_note       text,
  is_exam               boolean not null default false,
  completed_at          timestamptz,
  cancel_reason         text,
  created_at            timestamptz not null default now(),
  check (end_at > start_at),
  constraint teacher_no_overlap exclude using gist (
    teacher_id with =, tstzrange(start_at, end_at, '[)') with &&
  ) where (status <> 'cancelled')
);
create index on public.sessions (class_id, start_at);
create index on public.sessions (start_at);

-- Link meeting disimpan terpisah: tidak pernah terbaca langsung oleh peserta (FR-LIVE-03, FR-PUB-04).
create table public.session_meeting_links (
  session_id   uuid primary key references public.sessions (id) on delete cascade,
  join_url     text not null,
  host_url     text,
  passcode     text,
  updated_by   uuid references public.profiles (id),
  updated_at   timestamptz not null default now()
);

create table public.attendance (
  session_id uuid not null references public.sessions (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  status     public.attendance_status not null,
  marked_by  uuid not null references public.profiles (id),
  marked_at  timestamptz not null default now(),
  primary key (session_id, user_id)
);

create table public.holidays (
  day   date primary key,
  name  text not null
);
