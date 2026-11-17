-- =============================================================================
-- 0006 Komunikasi, Notifikasi, Mutu, Safeguarding, Permintaan Subjek Data
-- PRD §7.12, §7.15, §9.6, §11, §12.2
-- =============================================================================

create table public.announcements (
  id         uuid primary key default gen_random_uuid(),
  class_id   uuid references public.classes (id) on delete cascade,   -- null = pengumuman lembaga
  author_id  uuid not null references public.profiles (id),
  title      text not null,
  body       text not null,
  created_at timestamptz not null default now()
);

-- Pesan hanya peserta ↔ pengajar (bukan antar peserta; §11.2). Terekam & dapat diaudit.
create table public.message_threads (
  id          uuid primary key default gen_random_uuid(),
  learner_id  uuid not null references public.profiles (id) on delete cascade,
  teacher_id  uuid not null references public.teacher_profiles (user_id),
  class_id    uuid references public.classes (id) on delete set null,
  created_at  timestamptz not null default now(),
  last_message_at timestamptz,
  unique (learner_id, teacher_id)
);

create table public.messages (
  id         uuid primary key default gen_random_uuid(),
  thread_id  uuid not null references public.message_threads (id) on delete cascade,
  sender_id  uuid not null references public.profiles (id),
  body       text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index on public.messages (thread_id, created_at);

create table public.notification_preferences (
  user_id        uuid primary key references public.profiles (id) on delete cascade,
  email_enabled  boolean not null default true,
  whatsapp_enabled boolean not null default true,
  marketing_opt_in boolean not null default false,   -- persetujuan terpisah (FR-COM-06)
  updated_at     timestamptz not null default now()
);

-- Outbox notifikasi; dikirim oleh cron (email / WhatsApp Business API).
create table public.notifications (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  channel      text not null check (channel in ('email', 'whatsapp', 'in_app')),
  template     text not null,
  payload      jsonb not null default '{}'::jsonb,
  dedupe_key   text unique,
  send_after   timestamptz not null default now(),
  sent_at      timestamptz,
  attempts     int not null default 0,
  last_error   text,
  read_at      timestamptz,
  created_at   timestamptz not null default now()
);
create index on public.notifications (sent_at, send_after) where sent_at is null;
create index on public.notifications (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Mutu (§7.15)
-- ---------------------------------------------------------------------------
create table public.qa_reviews (
  id            uuid primary key default gen_random_uuid(),
  musyrif_id    uuid not null references public.profiles (id),
  teacher_id    uuid not null references public.teacher_profiles (user_id),
  submission_id uuid references public.recitation_submissions (id) on delete set null,
  verdict       text not null check (verdict in ('sesuai', 'perlu_perbaikan', 'tidak_sesuai')),
  feedback      text,
  score_delta   numeric(4,2),
  created_at    timestamptz not null default now()
);

create table public.satisfaction_surveys (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  class_id    uuid not null references public.classes (id) on delete cascade,
  teacher_id  uuid not null references public.teacher_profiles (user_id),
  trigger     text not null check (trigger in ('after_session_4', 'end_of_level')),
  rating      int not null check (rating between 1 and 5),
  comment     text,
  created_at  timestamptz not null default now(),
  unique (user_id, class_id, trigger)
);

-- ---------------------------------------------------------------------------
-- Safeguarding (§11.3; akses sangat terbatas)
-- ---------------------------------------------------------------------------
create table public.safeguarding_reports (
  id            uuid primary key default gen_random_uuid(),
  reporter_id   uuid not null references public.profiles (id),
  subject_user_id uuid references public.profiles (id),
  class_id      uuid references public.classes (id),
  category      text not null check (category in ('perilaku_pengajar', 'kontak_luar_platform', 'konten', 'perundungan', 'privasi', 'lainnya')),
  description   text not null,
  status        text not null default 'baru' check (status in ('baru', 'ditangani', 'investigasi', 'selesai')),
  assigned_to   uuid references public.profiles (id),
  due_at        timestamptz not null default (now() + interval '48 hours'),
  resolution    text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Permintaan subjek data (§12.2) & retensi (§12.3)
-- ---------------------------------------------------------------------------
create table public.data_requests (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id),
  requested_by  uuid not null references public.profiles (id),
  kind          text not null check (kind in ('access', 'correction', 'deletion', 'withdraw_consent')),
  details       text,
  status        text not null default 'diterima' check (status in ('diterima', 'diproses', 'selesai', 'ditolak')),
  handled_by    uuid references public.profiles (id),
  due_at        timestamptz not null default (now() + interval '3 days'),
  resolution    text,
  created_at    timestamptz not null default now(),
  closed_at     timestamptz
);

create table public.retention_runs (
  id          uuid primary key default gen_random_uuid(),
  ran_at      timestamptz not null default now(),
  category    text not null,
  purged      int not null,
  details     jsonb not null default '{}'::jsonb
);
