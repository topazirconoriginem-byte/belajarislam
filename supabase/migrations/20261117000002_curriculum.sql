-- =============================================================================
-- 0002 Kurikulum, Konten, Rubrik — PRD §5.1, §5.7, §9.2, §13
-- =============================================================================

create type public.content_status as enum ('draft', 'in_review', 'approved', 'published', 'archived');
create type public.content_label  as enum ('quran_text', 'hadith_source', 'teacher_explanation', 'general_education');
create type public.lesson_kind    as enum ('video', 'audio', 'pdf', 'quran_text', 'quiz', 'reading');

create table public.programs (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  title       text not null,
  summary     text,
  description text,
  status      public.content_status not null default 'draft',
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.levels (
  id                 uuid primary key default gen_random_uuid(),
  program_id         uuid not null references public.programs (id) on delete cascade,
  number             int not null check (number between 0 and 20),
  title              text not null,
  focus              text,
  typical_learner    text,
  duration_weeks     int not null default 10 check (duration_weeks between 1 and 52),
  status             public.content_status not null default 'draft',
  curriculum_version int not null default 1,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (program_id, number)
);

create table public.modules (
  id         uuid primary key default gen_random_uuid(),
  level_id   uuid not null references public.levels (id) on delete cascade,
  title      text not null,
  sort_order int not null default 0,
  status     public.content_status not null default 'draft',
  created_at timestamptz not null default now()
);

-- Sumber teks Al-Qur'an (§13.1): MSI, versi, status tashih/lisensi.
create table public.quran_sources (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  version        text not null,
  standard       text not null default 'Mushaf Standar Indonesia',
  tashih_status  text not null default 'belum_dikonfirmasi',  -- belum_dikonfirmasi | terkonfirmasi_lpmq
  license_note   text,
  is_default     boolean not null default false,
  created_at     timestamptz not null default now()
);
create unique index quran_sources_one_default on public.quran_sources (is_default) where is_default;

create table public.quran_ayahs (
  source_id uuid not null references public.quran_sources (id) on delete cascade,
  surah     int not null check (surah between 1 and 114),
  ayah      int not null check (ayah >= 1),
  text_ar   text not null,
  audio_path text,                       -- murattal berlisensi (storage path)
  primary key (source_id, surah, ayah)
);

create table public.content_assets (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null,          -- video | audio | pdf | image
  storage_path  text,                   -- bucket `content` (privat)
  video_provider text,                  -- mis. 'mux'; video tidak di-host sendiri (§15)
  video_ref     text,                   -- playback id provider
  duration_sec  int,
  downloadable  boolean not null default false,
  created_by    uuid references public.profiles (id),
  created_at    timestamptz not null default now()
);

create table public.lessons (
  id             uuid primary key default gen_random_uuid(),
  module_id      uuid not null references public.modules (id) on delete cascade,
  title          text not null,
  kind           public.lesson_kind not null,
  label          public.content_label not null default 'general_education',
  body_md        text,
  asset_id       uuid references public.content_assets (id),
  quran_range    jsonb,                 -- {"surah":1,"from":1,"to":7}
  quiz_id        uuid,                  -- FK ditambahkan setelah tabel quiz dibuat
  est_minutes    int not null default 7 check (est_minutes between 1 and 30),  -- lesson mikro 5–10 menit (FR-LRN-07)
  is_required    boolean not null default true,
  sort_order     int not null default 0,
  status         public.content_status not null default 'draft',
  submitted_by   uuid references public.profiles (id),
  musyrif_reviewed_by uuid references public.profiles (id),
  musyrif_reviewed_at timestamptz,
  board_approved_by   uuid references public.profiles (id),
  board_approved_at   timestamptz,
  version        int not null default 1,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  -- FR-CLS-01 / §13.2 / AC: tidak dapat dipublikasikan tanpa persetujuan reviewer.
  constraint publish_requires_approval check (
    status not in ('approved', 'published') or (musyrif_reviewed_by is not null and board_approved_by is not null)
  )
);
create index on public.lessons (module_id, sort_order);

-- Snapshot berversi saat terbit (§13.2, FR-CLS-08).
create table public.content_versions (
  id          uuid primary key default gen_random_uuid(),
  entity      text not null,
  entity_id   uuid not null,
  version     int not null,
  snapshot    jsonb not null,
  status      public.content_status not null,
  reviewer_id uuid references public.profiles (id),
  approved_at timestamptz,
  created_at  timestamptz not null default now(),
  unique (entity, entity_id, version)
);

-- ---------------------------------------------------------------------------
-- Rubrik (§5.7)
-- ---------------------------------------------------------------------------
create table public.competencies (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  name        text not null,
  descriptors jsonb not null default '{}'::jsonb,   -- {"1":"Belum...","2":...}
  sort_order  int not null default 0
);

insert into public.competencies (code, name, sort_order) values
  ('huruf_harakat', 'Pengenalan huruf & harakat', 1),
  ('makharij',      'Makharijul huruf',           2),
  ('sifat',         'Sifatul huruf',              3),
  ('tajwid',        'Hukum tajwid',               4),
  ('mad',           'Mad (panjang-pendek)',       5),
  ('kelancaran',    'Kelancaran',                 6),
  ('waqaf',         'Waqaf & ibtida''',           7);

-- Kompetensi yang relevan per level + skor minimal kelulusan (FR-ASM-03).
create table public.level_competencies (
  level_id      uuid not null references public.levels (id) on delete cascade,
  competency_id uuid not null references public.competencies (id),
  required      boolean not null default true,
  min_score     int not null default 3 check (min_score between 1 and 4),
  primary key (level_id, competency_id)
);

create trigger programs_touch before update on public.programs for each row execute function public.touch_updated_at();
create trigger levels_touch   before update on public.levels   for each row execute function public.touch_updated_at();
create trigger lessons_touch  before update on public.lessons  for each row execute function public.touch_updated_at();
