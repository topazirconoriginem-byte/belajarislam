-- =============================================================================
-- 0005 Belajar & Penilaian — PRD §5.2, §5.6, §7.3, §7.7–7.11, §8, §9.4
-- =============================================================================

create type public.submission_status as enum ('draft', 'submitted', 'needs_redo', 'accepted');
create type public.score_subject     as enum ('submission', 'exam', 'placement');
create type public.placement_status  as enum ('in_progress', 'submitted', 'scored');
create type public.exam_status       as enum ('assigned', 'submitted', 'scored', 'approved', 'rejected');

-- Event belajar (§8.4) — dipakai analitik agregat & progres; tanpa profiling perilaku (FR-RPT-05).
create table public.learning_events (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  event       text not null check (event in (
    'PLACEMENT_SUBMITTED','PLACEMENT_SCORED','LESSON_STARTED','LESSON_COMPLETED','QUIZ_SUBMITTED',
    'SESSION_SCHEDULED','SESSION_ATTENDANCE_MARKED','SESSION_COMPLETED',
    'RECITATION_SUBMITTED','RECITATION_REVIEWED','RECITATION_RETURNED','RECITATION_ACCEPTED',
    'LEVEL_EXAM_SUBMITTED','LEVEL_EXAM_SCORED','LEVEL_EXAM_APPROVED','LEVEL_COMPLETED','CERTIFICATE_ISSUED',
    'SIGNED_UP','ORDER_PAID')),
  class_id    uuid references public.classes (id) on delete set null,
  ref_id      uuid,
  occurred_at timestamptz not null default now()
);
create index on public.learning_events (event, occurred_at);
create index on public.learning_events (user_id, occurred_at);

create table public.lesson_progress (
  user_id      uuid not null references public.profiles (id) on delete cascade,
  lesson_id    uuid not null references public.lessons (id) on delete cascade,
  started_at   timestamptz not null default now(),
  watched_pct  numeric(5,2) not null default 0,
  completed_at timestamptz,
  primary key (user_id, lesson_id)
);

-- ---------------------------------------------------------------------------
-- Kuis (FR-ASM-01)
-- ---------------------------------------------------------------------------
create table public.quizzes (
  id         uuid primary key default gen_random_uuid(),
  level_id   uuid references public.levels (id),
  title      text not null,
  pass_pct   int not null default 70,
  shuffle    boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.quiz_questions (
  id          uuid primary key default gen_random_uuid(),
  quiz_id     uuid not null references public.quizzes (id) on delete cascade,
  kind        text not null check (kind in ('multiple_choice', 'true_false', 'matching', 'tajwid_pick')),
  prompt      text not null,
  prompt_ar   text,                 -- potongan ayat untuk "pilih hukum tajwid"
  options     jsonb not null,       -- [{"id":"a","text":"Idgham"}] / matching: {"left":[],"right":[]}
  answer      jsonb not null,       -- tidak pernah dikirim ke klien
  explanation text,
  sort_order  int not null default 0
);

alter table public.lessons add constraint lessons_quiz_fk foreign key (quiz_id) references public.quizzes (id);

create table public.quiz_attempts (
  id           uuid primary key default gen_random_uuid(),
  quiz_id      uuid not null references public.quizzes (id),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  answers      jsonb not null,
  score_pct    numeric(5,2) not null,
  passed       boolean not null,
  submitted_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Tes penempatan (§5.6, FR-PLC)
-- ---------------------------------------------------------------------------
create table public.placement_passages (
  id          uuid primary key default gen_random_uuid(),
  program_id  uuid references public.programs (id),
  tier        int not null,          -- bertingkat: 0..4 sesuai level
  title       text not null,
  text_ar     text not null,
  hint        text,
  sort_order  int not null default 0
);

create table public.placement_tests (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles (id) on delete cascade,
  program_id       uuid references public.programs (id),
  status           public.placement_status not null default 'in_progress',
  quiz_attempt_id  uuid references public.quiz_attempts (id),
  submitted_at     timestamptz,
  due_at           timestamptz,       -- SLA 48 jam
  assigned_to      uuid references public.profiles (id),
  created_at       timestamptz not null default now()
);
create index on public.placement_tests (status, due_at);

create table public.placement_recordings (
  id           uuid primary key default gen_random_uuid(),
  test_id      uuid not null references public.placement_tests (id) on delete cascade,
  passage_id   uuid not null references public.placement_passages (id),
  audio_path   text not null,
  duration_sec int,
  created_at   timestamptz not null default now(),
  unique (test_id, passage_id)
);

create table public.placement_results (
  id                  uuid primary key default gen_random_uuid(),
  test_id             uuid not null unique references public.placement_tests (id) on delete cascade,
  recommended_level_id uuid not null references public.levels (id),
  notes               text,
  scored_by           uuid not null references public.profiles (id),
  scored_at           timestamptz not null default now(),
  override_level_id   uuid references public.levels (id),   -- naik di atas rekomendasi butuh musyrif
  override_approved_by uuid references public.profiles (id)
);

-- ---------------------------------------------------------------------------
-- Tugas setoran & koreksi (§7.8)
-- ---------------------------------------------------------------------------
create table public.assignments (
  id           uuid primary key default gen_random_uuid(),
  class_id     uuid not null references public.classes (id) on delete cascade,
  session_id   uuid references public.sessions (id) on delete set null,
  title        text not null,
  instructions text,
  quran_range  jsonb,
  max_seconds  int not null default 300 check (max_seconds between 10 and 900),
  due_at       timestamptz,
  is_required  boolean not null default true,
  is_exam      boolean not null default false,       -- setoran ujian level (munaqasyah)
  created_by   uuid not null references public.profiles (id),
  created_at   timestamptz not null default now()
);
create index on public.assignments (class_id, due_at);

create table public.recitation_submissions (
  id            uuid primary key default gen_random_uuid(),
  assignment_id uuid references public.assignments (id) on delete cascade,  -- null = setoran bebas (FR-STR-10)
  class_id      uuid not null references public.classes (id) on delete cascade,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  attempt       int not null default 1,
  audio_path    text,                 -- bucket `recitations`: {user_id}/{submission_id}.{ext}
  mime_type     text,
  duration_sec  int,
  status        public.submission_status not null default 'draft',
  submitted_at  timestamptz,
  due_review_at timestamptz,
  keep_as_portfolio boolean not null default false,
  audio_purged_at timestamptz,        -- job retensi (§12.3)
  created_at    timestamptz not null default now(),
  unique (assignment_id, user_id, attempt)
);
create index on public.recitation_submissions (status, due_review_at);
create index on public.recitation_submissions (user_id, created_at);

create table public.recitation_reviews (
  id             uuid primary key default gen_random_uuid(),
  submission_id  uuid not null unique references public.recitation_submissions (id) on delete cascade,
  reviewer_id    uuid not null references public.profiles (id),
  outcome        public.submission_status not null check (outcome in ('needs_redo', 'accepted')),
  summary        text,
  reviewed_at    timestamptz not null default now()
);

create table public.review_annotations (
  id           uuid primary key default gen_random_uuid(),
  review_id    uuid not null references public.recitation_reviews (id) on delete cascade,
  timestamp_ms int not null check (timestamp_ms >= 0),
  comment      text,
  audio_path   text,          -- balasan audio contoh bacaan benar (bucket `review-audio`)
  created_at   timestamptz not null default now(),
  check (comment is not null or audio_path is not null)
);

create table public.rubric_scores (
  id            uuid primary key default gen_random_uuid(),
  subject       public.score_subject not null,
  subject_id    uuid not null,
  learner_id    uuid not null references public.profiles (id) on delete cascade,
  class_id      uuid references public.classes (id) on delete set null,
  level_id      uuid references public.levels (id),
  competency_id uuid not null references public.competencies (id),
  score         int not null check (score between 1 and 4),
  scorer_id     uuid not null references public.profiles (id),
  is_calibration boolean not null default false,   -- penilaian ulang musyrif (FR-ASM-07)
  scored_at     timestamptz not null default now(),
  unique (subject, subject_id, competency_id, scorer_id)
);
create index on public.rubric_scores (learner_id, competency_id, scored_at desc);

-- ---------------------------------------------------------------------------
-- Ujian level, hasil, sertifikat (FR-ASM-04, §8.3, §7.11)
-- ---------------------------------------------------------------------------
create table public.level_exams (
  id             uuid primary key default gen_random_uuid(),
  class_id       uuid not null references public.classes (id) on delete cascade,
  learner_id     uuid not null references public.profiles (id) on delete cascade,
  level_id       uuid not null references public.levels (id),
  assignment_id  uuid references public.assignments (id),
  submission_id  uuid references public.recitation_submissions (id),
  live_session_id uuid references public.sessions (id),
  attempt        int not null default 1,
  status         public.exam_status not null default 'assigned',
  scored_by      uuid references public.profiles (id),
  scored_at      timestamptz,
  approved_by    uuid references public.profiles (id),
  approved_at    timestamptz,
  remedial_plan  text,
  retake_at      timestamptz,
  created_at     timestamptz not null default now(),
  unique (class_id, learner_id, attempt),
  constraint approver_differs check (approved_by is null or approved_by <> scored_by)
);

create table public.level_results (
  id            uuid primary key default gen_random_uuid(),
  learner_id    uuid not null references public.profiles (id) on delete cascade,
  class_id      uuid not null references public.classes (id),
  level_id      uuid not null references public.levels (id),
  exam_id       uuid not null references public.level_exams (id),
  passed        boolean not null,
  attendance_pct numeric(5,2) not null,
  recitation_pct numeric(5,2) not null,
  mastery_pct   numeric(5,2) not null,
  approved_by   uuid not null references public.profiles (id),
  decided_at    timestamptz not null default now(),
  unique (exam_id)
);

create table public.certificates (
  id           uuid primary key default gen_random_uuid(),
  number       text not null unique,
  learner_id   uuid not null references public.profiles (id),
  level_result_id uuid not null unique references public.level_results (id),
  learner_name text not null,
  level_title  text not null,
  program_title text not null,
  teacher_name text not null,
  musyrif_name text not null,
  issued_at    timestamptz not null default now(),
  revoked_at   timestamptz,
  revoked_reason text,
  constraint revoke_reason check (revoked_at is null or revoked_reason is not null)
);

create table public.teacher_notes (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null references public.profiles (id),
  learner_id  uuid not null references public.profiles (id) on delete cascade,
  class_id    uuid references public.classes (id) on delete set null,
  body        text not null,
  shared_with_guardian boolean not null default false,   -- "ringkasan yang dibagikan" (§10)
  created_at  timestamptz not null default now()
);
