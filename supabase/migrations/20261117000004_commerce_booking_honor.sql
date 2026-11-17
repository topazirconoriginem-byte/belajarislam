-- =============================================================================
-- 0004 Commerce, Kredit Privat, Booking, Refund, Honor — PRD §5.4, §7.5, §7.17, §7.18, §9.5
-- =============================================================================

create type public.product_kind  as enum ('group_class', 'private_credits', 'placement_test');
create type public.order_status  as enum ('pending', 'paid', 'expired', 'failed', 'cancelled', 'refunded', 'partially_refunded');
create type public.refund_status as enum ('requested', 'approved', 'rejected', 'executed');
create type public.booking_status as enum (
  'booked', 'completed',
  'cancelled_by_learner',   -- ≥ batas jam: kredit kembali
  'cancelled_late',         -- < batas jam: kredit hangus
  'no_show_learner',        -- kredit hangus
  'cancelled_by_teacher',   -- kredit kembali + dicatat
  'no_show_teacher',        -- kredit kembali + dicatat
  'tech_issue'              -- diputuskan admin
);

create table public.products (
  id             uuid primary key default gen_random_uuid(),
  kind           public.product_kind not null,
  name           text not null,
  description    text,
  level_id       uuid references public.levels (id),
  class_id       uuid references public.classes (id),
  credits        int check (credits is null or credits > 0),
  validity_days  int,
  price_idr      bigint not null check (price_idr >= 0),
  active         boolean not null default true,
  created_at     timestamptz not null default now(),
  constraint credits_for_private check ((kind = 'private_credits') = (credits is not null))
);

alter table public.classes add constraint classes_price_product_fk
  foreign key (price_product_id) references public.products (id);

create table public.promo_codes (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique,
  percent_off   int check (percent_off between 1 and 100),
  amount_off    bigint check (amount_off > 0),
  quota         int,
  used_count    int not null default 0,
  valid_from    timestamptz,
  valid_until   timestamptz,
  active        boolean not null default true,
  check ((percent_off is null) <> (amount_off is null))
);

create table public.orders (
  id               uuid primary key default gen_random_uuid(),
  number           text not null unique default ('NHW-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 6))),
  buyer_id         uuid not null references public.profiles (id),      -- wali untuk remaja (FR-PAY-05)
  beneficiary_id   uuid not null references public.profiles (id),      -- peserta
  status           public.order_status not null default 'pending',
  subtotal_idr     bigint not null,
  discount_idr     bigint not null default 0,
  total_idr        bigint not null check (total_idr >= 0),
  promo_code_id    uuid references public.promo_codes (id),
  gateway          text not null default 'xendit',
  gateway_ref      text unique,         -- invoice id
  checkout_url     text,
  expires_at       timestamptz,
  paid_at          timestamptz,
  created_at       timestamptz not null default now()
);
create index on public.orders (buyer_id, created_at desc);
create index on public.orders (beneficiary_id);

create table public.order_items (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders (id) on delete cascade,
  product_id  uuid not null references public.products (id),
  class_id    uuid references public.classes (id),
  quantity    int not null default 1 check (quantity > 0),
  unit_price_idr bigint not null
);

alter table public.class_members add constraint class_members_order_fk
  foreign key (order_id) references public.orders (id);

create table public.payments (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid not null references public.orders (id),
  gateway        text not null,
  gateway_ref    text not null,
  method         text,             -- QRIS | VIRTUAL_ACCOUNT | EWALLET | CREDIT_CARD
  channel        text,
  status         text not null,
  amount_idr     bigint not null,
  raw_webhook_ref uuid,
  created_at     timestamptz not null default now(),
  unique (gateway, gateway_ref, status)
);

-- Idempotensi webhook (FR-PAY-03, AC: webhook ulang tidak menggandakan).
create table public.webhook_events (
  id           uuid primary key default gen_random_uuid(),
  gateway      text not null,
  event_key    text not null,         -- id unik event dari gateway
  payload      jsonb not null,
  processed_at timestamptz,
  result       text,
  received_at  timestamptz not null default now(),
  unique (gateway, event_key)
);

-- ---------------------------------------------------------------------------
-- Ledger kredit privat (§5.4, FR-BKG-04). Grant (+) memiliki expires_at;
-- konsumsi (−) dan pengembalian (+) merujuk ke grant asal.
-- ---------------------------------------------------------------------------
create table public.credit_ledger (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id),
  product_id    uuid references public.products (id),
  order_id      uuid references public.orders (id),
  grant_id      uuid references public.credit_ledger (id),   -- null = baris ini adalah grant
  delta         int not null check (delta <> 0),
  reason        text not null,   -- purchase | booking | cancel_refund | teacher_cancel_refund | admin_adjust | expired
  booking_id    uuid,
  balance_after int not null,
  expires_at    timestamptz,
  created_by    uuid references public.profiles (id),
  created_at    timestamptz not null default now(),
  constraint grant_shape check ((grant_id is null) = (reason in ('purchase', 'admin_adjust')))
);
create index on public.credit_ledger (user_id, created_at);
create index on public.credit_ledger (grant_id);
-- Satu grant pembelian per order (idempoten).
create unique index credit_ledger_purchase_once on public.credit_ledger (order_id) where reason = 'purchase';

create table public.bookings (
  id             uuid primary key default gen_random_uuid(),
  learner_id     uuid not null references public.profiles (id),
  teacher_id     uuid not null references public.teacher_profiles (user_id),
  class_id       uuid not null references public.classes (id),
  session_id     uuid not null unique references public.sessions (id),
  credit_ledger_id uuid references public.credit_ledger (id),
  recurring_group uuid,               -- jadwal tetap mingguan (FR-BKG-03)
  status         public.booking_status not null default 'booked',
  booked_by      uuid not null references public.profiles (id),
  cancelled_by   uuid references public.profiles (id),
  cancel_reason  text,
  cancelled_at   timestamptz,
  created_at     timestamptz not null default now()
);
create index on public.bookings (learner_id, status);
create index on public.bookings (teacher_id, status);

alter table public.credit_ledger add constraint credit_ledger_booking_fk
  foreign key (booking_id) references public.bookings (id);

-- ---------------------------------------------------------------------------
-- Refund maker-checker (FR-PAY-07; AC: dua orang berbeda)
-- ---------------------------------------------------------------------------
create table public.refunds (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references public.orders (id),
  amount_idr    bigint not null check (amount_idr > 0),
  reason        text not null,
  status        public.refund_status not null default 'requested',
  requested_by  uuid not null references public.profiles (id),
  approved_by   uuid references public.profiles (id),
  decided_at    timestamptz,
  executed_at   timestamptz,
  gateway_ref   text,
  created_at    timestamptz not null default now(),
  constraint maker_checker check (approved_by is null or approved_by <> requested_by)
);

create table public.scholarship_grants (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id),
  class_id    uuid references public.classes (id),
  credits     int,
  percent_off int,
  reason      text not null,
  granted_by  uuid not null references public.profiles (id),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Honor pengajar (§7.18)
-- ---------------------------------------------------------------------------
create type public.honor_status as enum ('draft', 'teacher_review', 'disputed', 'approved', 'paid');

create table public.honor_schemes (
  id                    uuid primary key default gen_random_uuid(),
  teacher_id            uuid references public.teacher_profiles (user_id),  -- null = default lembaga
  level_id              uuid references public.levels (id),                 -- null = semua level
  per_group_session_idr bigint not null default 0,
  per_private_session_idr bigint not null default 0,
  per_review_idr        bigint not null default 0,
  per_exam_idr          bigint not null default 0,
  pay_learner_late_cancel boolean not null default true,  -- pengajar tetap dibayar saat peserta batal mendadak (§5.4)
  effective_from        date not null default current_date,
  created_at            timestamptz not null default now()
);

create table public.honor_statements (
  id           uuid primary key default gen_random_uuid(),
  teacher_id   uuid not null references public.teacher_profiles (user_id),
  period_month date not null check (extract(day from period_month) = 1),
  status       public.honor_status not null default 'draft',
  total_idr    bigint not null default 0,
  teacher_note text,
  generated_at timestamptz not null default now(),
  reviewed_at  timestamptz,
  approved_by  uuid references public.profiles (id),
  approved_at  timestamptz,
  paid_at      timestamptz,
  paid_ref     text,
  unique (teacher_id, period_month)
);

create table public.honor_lines (
  id            uuid primary key default gen_random_uuid(),
  statement_id  uuid not null references public.honor_statements (id) on delete cascade,
  kind          text not null,   -- group_session | private_session | review | exam
  ref_id        uuid not null,
  occurred_at   timestamptz not null,
  description   text,
  amount_idr    bigint not null,
  unique (statement_id, kind, ref_id)
);

create table public.honor_adjustments (
  id            uuid primary key default gen_random_uuid(),
  statement_id  uuid not null references public.honor_statements (id) on delete cascade,
  amount_idr    bigint not null,   -- + bonus, − potongan
  reason        text not null,
  requested_by  uuid not null references public.profiles (id),
  approved_by   uuid references public.profiles (id),
  approved_at   timestamptz,
  created_at    timestamptz not null default now(),
  constraint layered_approval check (approved_by is null or approved_by <> requested_by)
);
