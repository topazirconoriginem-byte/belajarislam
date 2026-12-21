# Code Review Report — ilmuone (`belajarislam`)

**Date:** 2026-12-21
**Commit reviewed:** `f48ef52` on `master` (clean tree)
**Method:** I mapped the codebase with the ECC `codebase-onboarding` workflow. Six ECC reviewers then ran in parallel, each in its own context and read-only: `code-reviewer`, `typescript-reviewer`, `react-reviewer`, `database-reviewer`, `security-reviewer` and `pr-test-analyzer`. I merged duplicate findings and re-checked every CRITICAL and HIGH finding against the source myself (see the *Verified* notes).
**Constraint:** I changed no source, config or test file. Every item below is a suggestion.

> **Checks that could not run:** `node_modules` is not installed in this checkout, so `npm run lint`, `npm run typecheck` and `npm test` could not run (`'eslint' is not recognized…`). Results below come from reading the code, not from running the toolchain.
>
> `npm audit --omit=dev` (resolved from `package-lock.json`) reported **0 vulnerabilities**.

---

## 1. Executive Summary

ilmuone is well designed for its size. Business rules live in Postgres, through constraints, triggers, `security definer` RPCs and RLS on every table. The Next.js layer is thin, and the database has a real acceptance-test suite that runs every migration in PGlite.

The main risks are in three places:

1. **Gaps between layers.** Staff MFA is enforced only in Next.js and not in the database. A teacher's email and phone number are readable by any logged-in user through RLS. The `next` redirect guard can be bypassed.
2. **Concurrency and state-machine edge cases in money flows.** Expired seat holds can push a class over capacity. Credits can be double-spent. A payment webhook can roll back after the money has moved. A refunded order can flip back to paid.
3. **Silent failure handling in the app layer.** Supabase `{ error }` results are ignored. Form input is not validated. `datetime-local` values are parsed as UTC.

Testing covers the database well but has nothing for routes, the proxy, integrations or the UI, and there is no CI.

| Area | Risk | Summary |
|---|---|---|
| Architecture | 🟢 Low | Clear "DB is the source of truth" design, consistent route groups, feature flags in one module. Debt: no generated DB types, fragile text-patch migrations, no env validation. |
| Code Quality | 🟡 Medium | Consistent conventions, but many swallowed `{error}` results, hand-parsed `FormData` and duplicated helpers. One timezone bug runs through every `datetime-local` form. |
| Security | 🔴 High | One CRITICAL (teacher PII readable by every user). Several HIGH: open redirect, MFA not enforced at the DB, payment simulation fails open. The foundations are good: RLS everywhere, revoked grants, signed URLs, constant-time webhook token check. |
| Performance | 🟡 Medium | Missing FK and RLS indexes, availability queries that cannot use the GiST index, `rpc_trial_slots` making about 10⁴ queries per call, some page waterfalls. Fine at MVP scale, but it will degrade. |
| Testing | 🟠 Medium-High | 87 strong DB acceptance cases. No tests at all for routes, proxy, integrations or UI. No CI. Concurrency and payment state-machine edge cases are not covered. |

**Finding counts**

| Severity | Count |
|---|---|
| CRITICAL | 1 |
| HIGH | 11 |
| MEDIUM | 34 |
| LOW | 31 |
| **Total** | **77** |

---

## 2. Architecture & Conventions Map

### Stack (from `package.json` and config)

| Layer | Technology | Version |
|---|---|---|
| Language | TypeScript (`strict: true`) | ^5 |
| Framework | Next.js App Router. Cache Components and `partialPrefetching` are on; middleware lives in `src/proxy.ts` | 16.4.6 |
| UI | React, Tailwind v4 (`@tailwindcss/turbopack`) | 19.3.0 / 4.3.3 |
| Backend / DB | Supabase: Postgres, Auth, Storage and PostgREST, via `@supabase/ssr` and `@supabase/supabase-js` | 0.12.7 / 2.119 |
| Validation | zod, used only in `(auth)/actions.ts` | ^4.6.7 |
| Media | `tus-js-client` (resumable upload), `wavesurfer.js` | 4.3 / 8.1 |
| Tests | vitest with `@electric-sql/pglite`, DB only | 5.1 / 0.5 |
| Hosting | Vercel Hobby, region `hnd1`, daily crons in `vercel.json`. Supabase project in Tokyo. | — |
| Integrations | Xendit Invoice, Resend, WhatsApp Cloud API, Zoom/manual live. Each falls back to simulation or logging when it has no credentials. | — |

**Not detected:** Dockerfile, `.github/` CI, `.env.example`, Prettier config, generated `database.types.ts`, frontend, unit or e2e tests, and an error-tracking or observability SDK.

### Architectural pattern

This is a **full-stack monolith in a single repo**. A Next.js server (RSC plus server actions plus a few route handlers) sits over a **thick database** where business logic lives in SQL. The API style is server actions and PostgREST RPC. There is no custom REST or GraphQL layer, except for the webhook, cron, media and CSV routes.

### Key directories

```
src/app/(site)/            public pages (home, /program, /kelas, teacher profiles, certificate verification)
src/app/(auth)/            sign-up, sign-in, onboarding, MFA, password reset (+ actions.ts with zod)
src/app/(app)/<role>/      logged-in areas: belajar, pengajar, musyrif, admin, privasi, wali, pesan — each with actions.ts
src/app/api/               webhooks/xendit, cron/[job], media/[kind]/[id], sesi/[id]/masuk, ekspor/honor, admin/pendaftaran
src/app/auth/callback/     OAuth / email-link PKCE exchange
src/proxy.ts               session refresh, private-prefix gate, aal2 gate for staff
src/lib/                   auth, checkout, env, errors, features, settings, table-params, curriculum/syllabus, format
src/lib/integrations/      xendit, notify (Resend/WhatsApp), templates, live
src/lib/supabase/          createClient (RLS) / createAdminClient (service role)
src/components/            design system (ui.tsx, icons), recorder, players, data-table, lesson-explorer, …
supabase/migrations/       36 migrations: schema, helpers (0007), RPCs (0008–0010), RLS/storage (0011), later features
supabase/seed.sql, demo/   idempotent seed, demo reset/seed
tests/db/                  PGlite harness + 10 acceptance suites
```

### Entry points

- **HTTP:** `src/proxy.ts`, which matches everything except static assets, `api/webhooks` and `api/cron`. After that come route-group layouts, which wrap per-request data in `<Suspense>`.
- **Mutations:** `"use server"` files at `src/app/**/actions.ts`.
- **External:** `api/webhooks/xendit` (Xendit) and `api/cron/[job]` (the Vercel cron jobs `notifications`, `housekeeping`, `retention` and `honor`).

### Traced data flow: paying for a group class

1. **Entry.** A server action in `belajar/actions.ts` calls `requireViewer()` (`src/lib/auth.ts:53`), which reads claims and the profile through the RLS client.
2. **Order.** `rpc_create_order` (security definer) locks the promo and class, places a `held` seat (capacity trigger `enforce_class_capacity`, `0008:62`) and creates a `pending` order.
3. **Payment routing.** `startPayment()` (`src/lib/checkout.ts:10`) takes one of three paths:
   - free or bypass: `svc_apply_payment` is called directly;
   - manual: the order is marked `gateway='manual'` and waits for `rpc_confirm_manual_payment`;
   - gateway: `createInvoice()` (`src/lib/integrations/xendit.ts:23`) is called and `gateway_ref` is stored.
4. **Webhook.** `POST /api/webhooks/xendit`:
   - checks `verifyCallbackToken` with `timingSafeEqual` (`xendit.ts:48`);
   - calls `svc_apply_payment` through the service role (`0010:72`);
   - `svc_apply_payment` inserts into `webhook_events` idempotently, locks the order `FOR UPDATE`, checks the amount, sets the order to `paid`, inserts the payment, activates `class_members` and grants credits.
5. **Response.** JSON `{result}` is returned. On an RPC error the route returns 500 so Xendit retries.
6. **Notifications.** Rows are added to the `notifications` outbox, and the daily `cron/notifications` job sends them.

A second, read-side flow, joining a live session: `GET /api/sesi/[id]/masuk` → `rpc_get_join_url`, which checks membership and the time window and writes the `LIVE_LINK_ACCESSED` audit entry → `302` to the meeting URL with `no-referrer`.

### Detected conventions

- **Naming:**
  - Files are kebab-case and components are PascalCase.
  - SQL functions follow `rpc_*` (client-callable, authorizes internally), `svc_*` and `fn_*` (service or cron only), and `is_*`/`has_*`/`can_*` (RLS helpers).
  - Error codes look like `NHW_<KODE>: pesan`.
  - Test files are `*.test.ts` under `tests/db`.
- **Language:** UI, comments and errors are in Indonesian. Identifiers are in English, or mixed with Indonesian route names.
- **Error handling:**
  - SQL raises through `nhw_raise`. `friendlyError()` (`src/lib/errors.ts:2`) maps errors to UI text.
  - Server actions return `ActionState = {ok?, error?, message?}`.
  - Route handlers return `NextResponse.json({error}, {status})`.
- **Async:** `async/await`, with `Promise.all` for parallel reads in pages and `react.cache` for `getViewer`.
- **State:** server-first, with no client store. Table and tab state lives in the URL (`table-params.ts`, `?tab=`). Client state is local `useState` or `useActionState`.
- **Feature flags:** both `src/lib/features.ts` (env) **and** `policy_settings` (DB) must be enabled.
- **Testing:** DB acceptance tests through `createDb()`, `db.as(userId, fn)` (with RLS on) and `db.signUp()`, asserting `NHW_` error messages.
- **Git:** Conventional-ish commits (`feat:`, `feat(ui):`, `copy:`), merged by PRs from `feat/*` branches with merge commits.
- **Dead or hidden by design:** the guardian, child and teen flows, memorization, private group, private credits and placement test are hidden behind flags. This is intentional MVP scoping and is not counted as debt.

---

## 3. Findings & Suggestions

ID prefixes: `SEC` security, `DB` database, `QUAL` code quality, `TS` typing, `FE` React/UI, `PERF` performance, `TEST` tests, `ARCH` architecture. Paths are relative to the repo root. Migration files are shortened to their number, for example `0011` = `supabase/migrations/20261117000011_rls_storage.sql`.

### 🔴 CRITICAL

#### SEC-01 — Any logged-in user can read every active teacher's email, phone and birth month
- **Location:** `supabase/migrations/20261117000011_rls_storage.sql:56-64`
- **Category:** Security / data exposure (PII, UU PDP)
- **Issue:**
  - `profiles_read` allows a row when `exists (select 1 from teacher_profiles t where t.user_id = profiles.id and t.status='active')`.
  - `authenticated` keeps Supabase's default table-level `SELECT` on `profiles`. 0011 revokes only insert, update and delete. There is no column grant.
  - So anyone who signs up, which is free, can call `GET /rest/v1/profiles?select=full_name,email,phone,birth_year_month,learning_group` with the public publishable key and get the data for all active teachers.
- **Verified:** I read the policy and confirmed there is no `revoke select` or column-level grant on `profiles` in any migration.
- **Fix:** Remove the teacher branch. Public teacher data already comes from `teacher_profiles` (`display_name`, `bio`, `photo_path`, which are column-granted at `0011:198`).
  ```sql
  -- new migration
  drop policy profiles_read on public.profiles;
  create policy profiles_read on public.profiles for select to authenticated using (
    id = (select auth.uid())
    or (select public.is_ops())
    or public.has_any_role(array['finance','privacy_admin']::public.app_role[])
    or public.is_guardian_of(id)
    or public.teaches_learner(id)
    or public.supervises_learner(id)
  );
  ```
  If learners need a teacher's `full_name` from `profiles`, expose it through a `security invoker` view or an RPC that returns only `id, full_name`. Afterwards, audit any page that joins `profiles` for teacher names and switch it to `teacher_profiles.display_name`.

---

### 🟠 HIGH

#### SEC-02 — Open redirect through a backslash in `next`
- **Location:** `src/app/auth/callback/route.ts:9`; `src/app/(auth)/actions.ts:61,68`
- **Category:** Security / open redirect (phishing right after a real login)
- **Issue:** The guard is `startsWith("/") && !startsWith("//")`. `/\evil.com` passes it.
- **Verified:** `new URL("/\\evil.com", "https://a.com").href` resolves to `https://evil.com/` in Node.
- **Fix:** Add one shared helper and use it in all three places.
  ```ts
  // before
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/onboarding";
  // after — src/lib/safe-redirect.ts
  export function safeNext(raw: string | null, fallback: string): string {
    if (!raw || !/^\/(?![\/\\])[^\\\r\n]*$/.test(raw)) return fallback;
    try { return new URL(raw, "http://x").origin === "http://x" ? raw : fallback; } catch { return fallback; }
  }
  ```

#### SEC-03 — Staff MFA (aal2) is enforced only in Next.js, not in the database
- **Location:** `src/proxy.ts:49`, `src/lib/auth.ts:66`; all staff RPCs and RLS helpers (`0007`, `0011`); `src/app/api/ekspor/honor/route.ts:7`
- **Category:** Security / authentication bypass
- **Issue:**
  - `has_role()` and `is_ops()` never check `auth.jwt()->>'aal'`.
  - With a stolen staff password (an aal1 session), an attacker can skip the UI and call admin, finance or privacy RPCs and RLS reads straight through PostgREST.
  - The finance CSV export route also checks only `has_role('finance')`. It is not under a proxy staff prefix and does not call `requireRole`, so it works without MFA.
- **Verified:** A grep for `aal` in `supabase/migrations` returns no matches.
- **Fix:**
  ```sql
  create or replace function public.staff_aal_ok() returns boolean language sql stable as $$
    select coalesce(auth.jwt()->>'aal','') = 'aal2' or auth.role() = 'service_role'
  $$;
  -- inside has_role / is_ops for the staff roles (admin, finance, musyrif, privacy_admin, super_admin):
  ... and public.staff_aal_ok()
  ```
  ```ts
  // api/ekspor/honor/route.ts — before
  const { data: isFinance } = await sb.rpc("has_role", { p_role: "finance" });
  // after
  await requireRole("finance");
  ```

#### SEC-04 — Simulated payment is fail-open in production
- **Location:** `src/lib/integrations/xendit.ts:21`, `src/app/(app)/belajar/actions.ts:39-51`, `src/lib/checkout.ts:13`
- **Category:** Security / business-logic bypass (latent)
- **Issue:**
  - `simulatePayment` lets a buyer mark their own order PAID whenever `XENDIT_SECRET_KEY` is missing and `payment.mode != manual`.
  - Production currently has no Xendit key. One admin settings change (`payment.mode`), or a regression in `isManualPayment`, would make every class free.
  - `payment.bypass` is a second admin-settable bypass, and it has no audit trail (see SEC-08).
- **Fix:**
  ```ts
  // before
  export const paymentsSimulated = () => !env.xenditSecretKey();
  // after
  export const paymentsSimulated = () =>
    !env.xenditSecretKey() && process.env.VERCEL_ENV !== "production" && process.env.ALLOW_PAYMENT_SIM === "1";
  ```
  Also make `startPayment` return an error in production when no key is set, and ignore `payment.bypass` when `VERCEL_ENV === "production"`.

#### DB-01 — Paying on an expired hold can exceed the class capacity of 10
- **Location:** `0008_rpc_classes_booking.sql:69`
- **Category:** Database / concurrency and invariant
- **Issue:**
  - `enforce_class_capacity` returns early on any UPDATE where `old.status in ('held','active')`, even when the hold has expired.
  - The sequence is: hold A expires, B takes the seat, A pays. `svc_apply_payment` (or the manual confirm) then flips A from `held` to `active` with no capacity check, giving 11 members.
  - Cron runs daily and manual holds last 24 hours, so expired holds that have not yet been released are common.
- **Verified:** I read lines 62-79.
- **Fix:**
  ```sql
  -- before
  if tg_op = 'UPDATE' and old.status in ('held','active') and old.class_id = new.class_id then return new; end if;
  -- after
  if tg_op = 'UPDATE' and old.class_id = new.class_id
     and (old.status = 'active' or (old.status = 'held' and old.hold_expires_at > now())) then return new; end if;
  ```
  Then handle the resulting `CLASS_FULL` in `svc_apply_payment` (see DB-02).

#### DB-02 — `svc_apply_payment` can roll back a real payment, so it is never recorded
- **Location:** `0010_rpc_commerce_honor.sql:111-117`; trial patch `0036_trial.sql:240-242, 415`
- **Category:** Database / payment integrity
- **Issue:**
  - The `update class_members … status in ('held','withdrawn')` runs **outside** the `begin … exception` block. Reactivating a `withdrawn` row can raise `CLASS_FULL`, or `unique_violation` on `class_members_one_live`.
  - In the trial branch, `fn_activate_trial` raises `BAD_STATE` when the trial is cancelled, completed or no_show.
  - Either way the whole function rolls back, including the `webhook_events` row and the `payments` row. Xendit retries forever and no `PAID_BUT_FULL` alert is raised.
  - The inner `exception when others` also hides real bugs.
- **Fix:**
  ```sql
  begin
    update public.class_members set status='active', hold_expires_at=null
     where order_id=v_o.id and class_id=v_item.class_id and status in ('held','withdrawn');
    if not found then
      insert into public.class_members (class_id, user_id, status, order_id) values (v_item.class_id, v_o.beneficiary_id, 'active', v_o.id);
    end if;
  exception when sqlstate 'P0001' or unique_violation then
    perform public.log_audit('PAID_BUT_FULL','orders',v_o.id::text,v_o.beneficiary_id,jsonb_build_object('class',v_item.class_id));
    -- + enqueue ops notification for refund
  end;
  ```
  Apply the same pattern to the trial branch, recording the payment and logging `PAID_NEEDS_OPS`.

#### DB-03 — Credits can be double-spent under concurrent bookings
- **Location:** `0008:283-293` (`pick_credit_grant`), `0019:306-346` (`rpc_book_private`), and `rpc_cancel_booking` / `ledger_write`
- **Category:** Database / concurrency (money-like)
- **Issue:**
  - The balance is checked without a lock.
  - `FOR UPDATE` on the grant row does not re-evaluate the `remaining > 0` subquery over child ledger rows.
  - Two parallel bookings against a balance of 1 can both succeed.
  - The feature is off in the MVP (`feature.private_credits`), but this must be fixed before it is turned on.
- **Fix:**
  ```sql
  -- first statement of rpc_book_private, rpc_cancel_booking, and the credit branch of svc_apply_payment
  perform pg_advisory_xact_lock(hashtextextended('credit:' || p_learner::text, 0));
  ```
  Also add a deferred constraint trigger that asserts `sum(delta) >= 0` per grant.

#### DB-05 — A late PAID webhook re-marks a refunded or cancelled order as paid
- **Location:** `0010_rpc_commerce_honor.sql:91-101`
- **Category:** Database / payment state machine
- **Issue:**
  - The only guard is `v_o.status = 'paid'`. A PAID or SETTLED event with a different `event_key` (for example `id:SETTLED` after `id:PAID`, or a retry after a refund) passes for `refunded`, `partially_refunded` and `cancelled` orders.
  - The order then flips back to `paid`, the promo `used_count` is counted again, and enrollment is reactivated.
- **Fix:**
  ```sql
  if v_o.status in ('paid','refunded','partially_refunded') then
    update public.webhook_events set processed_at=now(), result='ignored_'||v_o.status where id=v_event;
    return 'already_'||v_o.status;
  end if;
  ```
  Payments on `cancelled` or `expired` orders should go to an explicit "late payment" path (audit plus ops notification) and should not silently re-enroll.

#### QUAL-01 — `startPayment` ignores every database error
- **Location:** `src/lib/checkout.ts:16-17, 22, 33, 35`; also `src/app/(app)/belajar/actions.ts:47`
- **Category:** Code quality / error handling (payments)
- **Issue:**
  - In the free or bypass branch, if `svc_apply_payment` fails, the user is still redirected to a "transaction" page and the order stays pending.
  - If the `gateway_ref` update fails, later webhooks return `unknown_order`.
  - `new Date(order.expires_at!)` with a null value gives `NaN`, and `Math.max(600, NaN)` is `NaN`, so an invalid `invoice_duration` is sent to Xendit.
- **Fix:**
  ```ts
  // before
  await admin.rpc("svc_apply_payment", { ... });
  // after
  const { error } = await admin.rpc("svc_apply_payment", { ... });
  if (error) { console.error("[pay]", error.message); return { error: friendlyError(error) }; }

  const secs = order.expires_at ? Math.floor((Date.parse(order.expires_at) - nowMs()) / 1000) : 3600;
  durationSeconds: Math.max(600, secs),
  ```

#### QUAL-02 — `datetime-local` and `date` inputs are parsed in the server's timezone (UTC)
- **Location:**
  - `src/app/(app)/pengajar/actions.ts:56, 100, 157-158`
  - `src/app/(app)/musyrif/actions.ts:14`
  - `src/app/(app)/admin/actions.ts:333`
- **Category:** Correctness / timezone
- **Issue:**
  - `new Date("2026-12-31T08:00")` on Vercel means 08:00 UTC, which is 15:00 WIB. That shifts teacher time-off (`ketersediaan`), assignment and exam deadlines, and retake dates by 7 hours.
  - `createPromo.valid_until` ends at 07:00 WIB on its last day, while `updatePromo` correctly uses `T23:59:59+07:00`.
  - `pengajar/actions.ts:100` and `:157` throw `RangeError` on an empty value instead of returning an `ActionState`.
- **Verified:** The inputs are `type="datetime-local"` (`pengajar/ketersediaan/page.tsx:52-53`, `pengajar/kelas/[id]/page.tsx:106`, `musyrif/page.tsx:71`).
- **Fix:** Add one helper that uses the profile's timezone (default `Asia/Jakarta`).
  ```ts
  // src/lib/format.ts
  export function localToIso(s: FormDataEntryValue | null, offset = "+07:00"): string | null {
    const v = typeof s === "string" ? s : "";
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return new Date(`${v}:00${offset}`).toISOString();
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(`${v}T23:59:59${offset}`).toISOString();
    return null;
  }
  // usage
  const due = localToIso(fd.get("due_at"));
  if (!due) return { error: "Tanggal tenggat tidak valid" };
  ```

#### TEST-01 — Routes, proxy and security-critical glue have no tests
- **Location:** `src/app/api/webhooks/xendit/route.ts`, `src/proxy.ts`, `src/lib/auth.ts`, `src/app/api/media/[kind]/[id]/route.ts`, `src/app/api/cron/[job]/route.ts`
- **Category:** Testing
- **Issue:** The webhook token check (401), payload handling (400), retry path (500), proxy aal2 redirect, authorize-before-sign in the media route and the cron secret are all untested. A regression in any of them, such as an always-true token check or a broken matcher, would ship unnoticed.
- **Fix:** Add vitest unit tests that mock the Supabase clients.
  ```ts
  vi.mock("@/lib/supabase/server", () => ({ createAdminClient: () => ({ rpc }) }));
  it("401 tanpa token", async () => {
    const res = await POST(new Request("http://x", { method: "POST", headers: { "x-callback-token": "bad" }, body: "{}" }));
    expect(res.status).toBe(401); expect(rpc).not.toHaveBeenCalled();
  });
  // media: user client returns no row → 403/404 and createSignedUrl never called
  // proxy: claims.aal="aal1" on /admin → redirect /mfa
  ```

#### TEST-02 — No CI pipeline
- **Location:** repo root (no `.github/`)
- **Category:** Testing / process
- **Issue:** Nothing runs lint, typecheck, tests or build on a push or PR. The CRLF migration-patch failure described in `CLAUDE.md` is exactly the kind of thing CI would catch. Production deploys are triggered by hand, which makes a gate more important, not less.
- **Fix:** `.github/workflows/ci.yml`:
  ```yaml
  - run: npm ci
  - run: npm run lint && npm run typecheck && npm test
  - run: npm run build
    env: { NEXT_PUBLIC_SUPABASE_URL: http://localhost, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: dummy }
  - run: "! git grep -lI $'\r' -- supabase/migrations"   # fail on CRLF
  - run: npm audit --omit=dev --audit-level=high
  ```

---

### 🟡 MEDIUM

#### Security

**SEC-05 — Unpublished or paid content assets are readable by any user**
- **Location:** `0011:100`; `src/app/api/media/[kind]/[id]/route.ts:46-49`
- **Issue:** `assets_read … using (true)` exposes every `content_assets` row. The `konten` branch then signs the file with the service role and does not check that the lesson is published or that the user is enrolled. Anyone with the UUID gets the file.
- **Fix:** Scope the policy to staff, or to assets linked to a published lesson the user can view.
  ```sql
  create policy assets_read on public.content_assets for select to authenticated using (
    (select public.is_staff()) or exists (select 1 from public.lessons l where l.asset_id = content_assets.id and l.status='published' /* + existing lesson-access check */));
  ```

**SEC-06 — No rate limiting on auth, OTP, email or checkout paths**
- **Location:**
  - `src/app/(auth)/actions.ts` (signIn, signUp, reset)
  - `src/app/(app)/wali/actions.ts:13` (`startPhoneOtp`, which sends a paid WhatsApp message)
  - `src/app/(app)/belajar/actions.ts:57` (consent email)
  - `api/media`
- **Issue:** Supabase Auth limits cover only part of this. OTP and email sends cost money and can be used for spam.
- **Fix:** Add Vercel Firewall rate-limit rules for `/masuk`, `/daftar` and `/api/media`. Add per-user counters in SQL inside `svc_start_phone_verification` and `svc_request_guardian_consent`, for example at most 3 per hour.

**SEC-07 — RLS helpers are executable by `anon` and `authenticated` with an arbitrary user id**
- **Location:** `0011:33-50` (blanket grant loop); helpers in `0007`
- **Issue:**
  - `has_role(role, uuid)`, `is_guardian_of`, `is_class_member`, `can_access_submission(uuid, uuid)`, `teacher_gender(uuid)` and `honor_scheme_for(…)` let anyone ask about roles, relationships, gender or honor rates for a known UUID.
  - The loop also grants `authenticated` EXECUTE on every new function by default.
- **Fix:** Revoke these helpers from `anon`. Add a guard to each (`if p_user is distinct from auth.uid() and not is_staff() then return false;`). Add `alter default privileges in schema public revoke execute on functions from authenticated;` so new functions are denied by default.

**SEC-08 — `policy_settings` changes are not audited or validated**
- **Location:** `0011:86-88`; `src/app/(app)/admin/actions.ts:187`
- **Issue:**
  - Ops can flip `payment.mode`, `payment.bypass`, `feature.*` and `retention.*` with no trace and no value check.
  - Every key is readable by every authenticated user.
  - `payment.bypass` was `true` from 0027 until 0031.
- **Fix:** Add an audit trigger plus per-key validation, and restrict reads to an allow-list view.
  ```sql
  create trigger policy_settings_audit before update on public.policy_settings
    for each row execute function public.policy_settings_audit();  -- log_audit('SETTING_CHANGED', old→new), set updated_by
  ```

**SEC-09 — Webhook payload is not validated**
- **Location:** `src/app/api/webhooks/xendit/route.ts:13-17`
- **Issue:** Malformed JSON throws and returns 500, so Xendit retries indefinitely. Field types are cast rather than checked, and `p_event_key` is built from unvalidated values.
- **Fix:**
  ```ts
  const Body = z.object({ id: z.string().min(1), status: z.string().min(1), external_id: z.string().optional(),
    paid_amount: z.number().nonnegative().optional(), amount: z.number().nonnegative().optional(),
    payment_method: z.string().optional(), payment_channel: z.string().optional() });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad payload" }, { status: 400 });
  ```

**SEC-10 — Weak environment hygiene around auth and demo data**
- **Location:** `supabase/config.toml:168`; `supabase/demo/demo_seed.sql:7-47`
- **Issue:**
  - `https://*.vercel.app/auth/callback` is allowed as a redirect, which means any attacker-owned Vercel project is allowed. This is local config, but it is risky if it is ever pushed.
  - `minimum_password_length = 6`.
  - The demo seed creates confirmed `@nahwa.test` users with a shared, known password in the **same Supabase project as production**.
- **Fix:** Allow only the exact production callback URL. Set the minimum password length to at least 8. Never seed demo users on the production project, or run a "delete demo auth users" step before launch.

#### Database

**DB-06 — Refunds can exceed the order total, and credits are not clawed back**
- **Location:** `0010:169-214`
- **Issue:**
  - Several `requested` refunds can each pass the cap, because the cap counts only approved and executed refunds and there is no order lock. `rpc_decide_refund` does not recheck the cap.
  - Execution withdraws members only on a full refund and never reverses the `private_credits` grant. This part is PLAUSIBLE.
- **Fix:** In `rpc_request_refund`, use `select … from orders where id = p_order for update` and count `status in ('requested','approved','executed')`. Recheck the cap in `rpc_decide_refund`. On execution, insert a negative ledger row for the unused credits.

**DB-07 — `rpc_honor_adjust_approve` can be approved twice**
- **Location:** `0010:321-331`
- **Issue:** It never checks `approved_by is null` or the statement status. A second approval adds the amount to `total_idr` again, even on approved or paid statements.
- **Fix:**
  ```sql
  if v_a.approved_by is not null then perform public.nhw_raise('STATE','Sudah disetujui'); end if;
  if (select status from public.honor_statements where id = v_a.statement_id) not in ('draft','disputed')
    then perform public.nhw_raise('LOCKED','Laporan sudah dikunci'); end if;
  ```

**DB-08 — Promo quota can be oversubscribed**
- **Location:** `0010:43-49, 105`
- **Issue:** The quota is checked when the order is created, but `used_count` is incremented only on payment, so N pending orders can exceed it. There is no per-user limit.
- **Fix:** Reserve on creation (increment, then release on expiry or cancel), or re-validate at payment time and record a mismatch.

**DB-09 — Availability queries cannot use the exclusion GiST index**
- **Location:** `0003:163-165` (index uses `tstzrange(start_at,end_at,'[)')`) vs `0036:135`, `0008:354`
- **Issue:** The queries use the two-argument `tstzrange`, and `teacher_is_available` filters on `(start_at at time zone tz)::date`, which is not sargable. Both cause sequential scans.
- **Fix:**
  ```sql
  create index sessions_teacher_live_idx on public.sessions (teacher_id, start_at, end_at) where status <> 'cancelled';
  -- query: s.start_at < p_end and s.end_at > p_start
  ```

**DB-10 — `rpc_trial_slots` makes about 10⁴ queries per call and writes on a read path**
- **Location:** `0036:139-152`, `0008:337-362`
- **Issue:**
  - It loops over teachers, then up to 31 days, then candidate slots, calling `teacher_is_available` (4 or more queries) for each.
  - It also calls `fn_release_expired_trials()` (writes) on every page view, and any user can trigger it.
- **Fix:** Generate slots set-based (`generate_series` joined to `teacher_availability`, with an anti-join on `sessions` and `teacher_time_off`). Release expired trials only in cron and in the book and cancel RPCs. Cache the result for 30-60 seconds.

**DB-11 — Missing indexes on foreign keys and RLS predicates**
- **Location:** `0003`–`0006`
- **Fix (selection):**
  ```sql
  create index on public.class_members (class_id, status);
  create index on public.order_items (order_id);
  create index on public.payments (order_id);
  create index on public.credit_ledger (order_id);
  create index on public.credit_ledger (booking_id);
  create index on public.recitation_submissions (class_id);
  create index on public.classes (level_id);
  create index on public.teacher_profiles (supervisor_id);
  create index on public.message_threads (teacher_id);
  create index on public.trials (user_id);
  create index on public.teacher_availability (teacher_id, weekday);
  ```
  Run the Supabase advisor (`unindexed_foreign_keys`) after the DDL.

**DB-12 — RLS policies call `auth.uid()` once per row**
- **Location:** `0011:56-413`, `0007`
- **Issue:** A bare `auth.uid()` and row-dependent `security definer` helpers are evaluated for each row on list screens.
- **Fix:** Wrap them as `(select auth.uid())` and `(select public.is_ops())`, and put the cheap predicates first. For heavy list pages, use `_by_ids` RPCs.

**DB-13 — Cron logic assumes a cadence finer than daily**
- **Location:** `0010:401-429` (`fn_sla_sweep`), `0008:144-172`; `vercel.json`
- **Issue:**
  - Items due 12-24 hours ahead never get the "due in 12h" reminder.
  - The "1h before session" reminder is sent up to 24 hours late, because the sender runs daily.
  - `row_count` reports only the last insert.
- **Fix:** Move the sweep and the sender to Supabase `pg_cron` (hourly), or widen the windows to 36 hours and drop the "1h" template while the cadence stays daily.

**DB-14 — Text-patch migrations can silently do nothing**
- **Location:** `0012:7-11`, `0013:46-50` (`if position(...)>0` skips silently), `0018:284-286`, `0019:80-100`; `replace(d, E'\nbegin\n', …)` in `0031` and `0036` replaces every occurrence
- **Fix:** Use one helper that raises unless the pattern occurs exactly once, and add a test that fingerprints the final function bodies.
  ```sql
  create function _patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
  declare d text := replace(pg_get_functiondef(p_sig), E'\r\n', E'\n');
  begin
    if array_length(string_to_array(d, p_old), 1) <> 2 then raise exception 'patch % gagal', p_sig; end if;
    execute replace(d, p_old, p_new);
  end $$;
  ```

**DB-15 — Certificate numbers can be enumerated**
- **Location:** `0009_rpc_learning.sql:452-457, 529-534`
- **Issue:** The format is `NHW/YYYY/<count+1>-<4 hex>`, which leaves 16 bits to guess. The anon RPC returns the learner's name and has no rate limit. `count(*)+1` also races.
- **Fix:** Use a sequence for the number plus a separate verification token of at least 10 hex characters, and have the public RPC take the token.

#### Code quality

**QUAL-03 — Server actions fail silently**
- **Location:**
  - `belajar/actions.ts` (`joinWaitlist`, `togglePortfolio`)
  - `pengajar/actions.ts` (`removeAvailability`)
  - `admin/actions.ts:187, 331, 362, 388` (an `update().eq()` that matches 0 rows is reported as success)
  - `log_audit` results are ignored everywhere
- **Issue:** Users see "Tersimpan." or `?ok=waitlist` for writes that RLS rejected or that matched no row, and an audit entry is written for a change that never happened.
- **Fix:**
  ```ts
  const { data, error } = await sb.from("policy_settings").update(patch).eq("key", key).select("key");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return { error: "Data tidak ditemukan atau Anda tidak berwenang" };
  ```

**QUAL-04 — Cron jobs report success they did not achieve**
- **Location:** `src/app/api/cron/[job]/route.ts:26-50, 55-62, 65-66, 91-93`
- **Issue:**
  - `notifications` marks rows as sent when nothing was delivered: unknown template, preference off, or missing email or phone.
  - `honor` loops one at a time, ignores errors, uses only `status='active'` while the manual action also includes `on_leave`, and reports `generated: teachers.length` regardless of failures.
  - `retention` returns early, so placement purging never runs when the first RPC fails.
  - `housekeeping` returns 200 even when a sub-job fails.
- **Fix:** Set `sent_at` only after a real send, and record `last_error: "skipped: <reason>"` otherwise. Count real successes. Return `status: errors.length ? 500 : 200` so failures show up in Vercel cron monitoring.

**QUAL-05 — `updateTeacher` rewrites verification history on every save**
- **Location:** `src/app/(app)/admin/actions.ts:156-166`
- **Issue:** When the box is ticked, every save overwrites `profile_verified_at`, `profile_verified_by` and `safeguarding_trained_at` with now and the current admin, so the audit history is lost.
- **Fix:** Set these fields only on a false-to-true transition, or route them through the existing `setProfileVerified` action in `admin/pengajar/actions.ts`.

**QUAL-06 — `setUserStatus` ignores a failed login ban**
- **Location:** `src/app/(app)/admin/actions.ts:120-135`
- **Issue:** If `auth.admin.updateUserById(... ban_duration)` fails, the profile shows "suspended" but the user's sessions keep working. `status` is not allow-listed, and an admin can suspend their own account.
- **Fix:** Check `bErr`, allow-list `["active","suspended","deactivated"]`, and reject `userId === v.userId`.

**QUAL-07 — `createClass` is not atomic and hardcodes catalog defaults**
- **Location:** `src/app/(app)/admin/actions.ts:23-60`
- **Issue:**
  - It inserts a product, then a class, then updates the product. The compensating delete and the final update ignore their errors, which can leave an orphan product.
  - Defaults are hardcoded: capacity 8, quota 4, 90 minutes, and a 50000 fallback price. `CLAUDE.md` says these should come from `policy_settings`.
  - `Number(fd.get("capacity") ?? 8)` yields 0 for an empty string.
- **Fix:** Move the logic into `rpc_admin_create_group_class`, following the existing private-class RPC, and read the defaults with `settingNumber()`.

**QUAL-08 — Server actions are not schema-validated**
- **Location:** every `src/app/(app)/**/actions.ts`. zod is imported only in `(auth)/actions.ts`. There are about 205 `String(fd.get())`, 59 `Number(fd.get())` and 31 `as string`.
- **Issue:** A missing field becomes the string `"undefined"` or `"null"`, an empty number becomes `0`, and `NaN` is never caught. The DB is the final guard, but users get confusing errors and some writes are wrong (QUAL-07). `fd.getAll("time")[i]` is paired with `getAll("weekday")` by index, so misaligned arrays break it.
- **Fix:** Add a shared `src/lib/form.ts`.
  ```ts
  export const parseForm = <T extends z.ZodType>(s: T, fd: FormData) => s.safeParse(Object.fromEntries(fd));
  const Schema = z.object({ level_id: z.uuid(), starts_on: z.iso.date(), capacity: z.coerce.number().int().min(1).max(10) });
  const r = parseForm(Schema, fd); if (!r.success) return { error: r.error.issues[0].message };
  ```

**QUAL-09 — Refund execution mixes up gateway and DB failures**
- **Location:** `src/app/(app)/admin/actions.ts:262-277`
- **Issue:**
  - `r.orders` is dereferenced without a null check.
  - One `try` wraps both `createRefund` and `rpc_mark_refund_executed`. If the DB step fails after the gateway has refunded, the UI says "Gateway menolak refund".
  - `String(e).slice(0,200)` leaks raw error text to the UI.
- **Fix:** Narrow `o` first. Wrap only the gateway call. If the DB step fails after a successful refund, log it and raise an ops alert, because the money has already moved.

#### TypeScript

**TS-01 — No generated Supabase types, so 86 `as unknown as` casts**
- **Location:** `src/lib/supabase/server.ts:9,28`, `client.ts`; casts in `admin/kelas/page.tsx:47-79`, `belajar/page.tsx:39-134`, `cron/[job]/route.ts:39`, `lib/auth.ts:39-42`, and others
- **Issue:** Column typos, wrong RPC argument names and object-versus-array join shapes are not checked at compile time. Casts such as `(m.profiles as unknown as {...}).full_name` crash on an empty join. `npm run db:types` exists, but its output is not committed or used.
- **Fix:** Generate `database.types.ts` and pass the `Database` generic.
  ```ts
  createServerClient<Database>(url, key, { ... })
  const one = <T,>(r: T | T[] | null) => (Array.isArray(r) ? r[0] ?? null : r);
  ```
  Derive `AppRole` from `Database["public"]["Enums"]["app_role"]`. Add a CI step that fails when the types are out of date.

#### React / UI

**FE-01 — Recorder leaks its audio loop and blob URLs**
- **Location:** `src/components/recorder.tsx:61-65, 77-85, 128, 162-196`
- **Issue:**
  - **Verified:** the `requestAnimationFrame` loop stops only when `streamRef.current` is null, and nothing ever sets it to null. The `AudioContext` is never closed, and calling `checkMic` twice stacks two loops.
  - The blob URL is never revoked.
  - `findPreviousUploads()` has no `.catch`, so the UI can hang on "uploading".
  - When the token is missing, the request is sent with `Bearer undefined`, and the token is never refreshed during long retries.
- **Fix:**
  ```ts
  const rafRef = useRef(0); const ctxRef = useRef<AudioContext | null>(null);
  const teardown = () => { cancelAnimationFrame(rafRef.current); ctxRef.current?.close();
    streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; };
  // tick: rafRef.current = requestAnimationFrame(tick);
  useEffect(() => () => { teardown(); if (blobUrl) URL.revokeObjectURL(blobUrl); }, [blobUrl]);
  ```

**FE-02 — Forms lose their input after a failed submit**
- **Location:** `src/components/forms.tsx:26-28`, `src/app/(auth)/daftar/signup-form.tsx:15`, `session-plan-editor.tsx`
- **Issue:** React 19 resets uncontrolled fields after a form action. A server error during sign-up clears name, email and password.
- **Fix:** Return the submitted values in `ActionState` and use them as `defaultValue`. Move focus to the error `Notice`, and set `aria-invalid` and `aria-describedby` on the field.

**FE-03 — Ayah selection is mouse-only**
- **Location:** `src/components/quran-viewer.tsx:26, 38`
- **Issue:** The `<li onClick>` has no role, `tabIndex` or keyboard handler, so keyboard and screen-reader users cannot play the recitation audio. `key={a.ayah}` and the `ayahs[0].surah` audio URL break when a list spans more than one surah.
- **Fix:** Put a `<button type="button" aria-pressed={…}>` inside the `li`, use `key={`${a.surah}:${a.ayah}`}`, and build the URL with `a.surah`.

**FE-04 — The MFA enrolment effect races with itself**
- **Location:** `src/app/(auth)/mfa/mfa-client.tsx:15-27`
- **Issue:** The effect has no cancellation flag. Under Strict Mode or a quick remount, two enrolments run, and the second unenrolls the factor whose QR code is shown. `createClient()` also runs on every render.
- **Fix:** Add a `let ignore = false` cleanup flag and hold the client with `useState(() => createClient())`. Consider starting enrolment from an explicit button.

#### Performance

**PERF-01 — The admin content page waterfalls and over-fetches**
- **Location:** `src/app/(app)/admin/konten/page.tsx:66-73`
- **Issue:** `programs`, `levels` and `topicOptions` load one after another, and the query embeds `body_md` for every lesson in the program.
- **Fix:** Run independent queries with `Promise.all`, and fetch `body_md` only for the lesson that is open.

**PERF-02 — The learner dashboard makes N progress RPCs and queries disabled features**
- **Location:** `src/app/(app)/belajar/page.tsx:25-31, 52-56`
- **Issue:** It calls `fn_class_progress` once per class, and queries `memorization_progress` even when `MEMORIZATION_ENABLED` is false.
- **Fix:** Run the memorization query only when the flag is on, and add a batch `fn_classes_progress(p_learner)`.

#### Testing

**TEST-03 — No systematic RLS negative tests**
- **Location:** `tests/db/*`
- **Issue:** There are about 109 policies but only about 5 negative "A cannot read B" checks, and none for storage. SEC-01 is exactly what such a sweep would have caught.
- **Fix:**
  ```ts
  for (const t of ["orders","payments","credit_ledger","trials","notifications","recitation_submissions","consent_records"])
    it(`B tidak bisa membaca ${t} milik A`, async () => {
      const r = await db.as(B, (tx) => tx.query(`select 1 from ${t} where user_id = $1`, [A]));
      expect(r.rows).toHaveLength(0);
    });
  it("peserta tidak bisa membaca email/telepon pengajar", ...); // SEC-01 regression
  ```

**TEST-04 — Payment state machine and credit FIFO have only happy-path tests**
- **Location:** `tests/db/acceptance.test.ts:125-153, 218`; `mvp-switches.test.ts:41-71`
- **Missing cases:**
  - EXPIRED after PAID;
  - PAID after a refund (DB-05);
  - underpayment;
  - unknown `gateway_ref`;
  - paying on an expired hold when the class is full (DB-01/02);
  - FIFO consumption across grants with different expiry;
  - a refund returning credit to the original grant;
  - confirming twice, or by a learner;
  - refund execution.
- **Fix:** Add table-driven cases per order status × event status.

**TEST-05 — Tests depend on shared state and the wall clock**
- **Location:** `tests/db/acceptance.test.ts:20` (one `beforeAll` DB for 41 tests), `:146`, `:337`, `:378`
- **Issue:** Later tests depend on earlier ones, so `-t "refund"` (the command recommended in `CLAUDE.md`) and `it.only` can give false results. Date math based on `now()` can flake around midnight, a year boundary or a weekday.
- **Fix:** Add a per-test SAVEPOINT and rollback in the harness, a fixed-clock override for `now()`, and verify with `vitest --sequence.shuffle`.

#### Architecture

**ARCH-01 — Environment variables are validated lazily and have unsafe fallbacks**
- **Location:** `src/lib/env.ts`; `src/lib/integrations/notify.ts:36`
- **Issue:**
  - A missing secret only surfaces on the first request.
  - `emailFrom` falls back to the old brand (`noreply@nahwa.id`) and `adminWhatsapp` to a dummy number (`6281200000000`).
  - A WhatsApp URL without a token sends `Bearer undefined`.
  - There is no `.env.example`.
- **Fix:** Validate with a zod schema once, in `instrumentation.ts`. Keep the `NEXT_PUBLIC_*` references literal. Make the WhatsApp URL and token required together. Commit a `.env.example`.

---

### 🟢 LOW

| ID | Location | Issue | Suggested fix |
|---|---|---|---|
| SEC-11 | `src/app/api/cron/[job]/route.ts:18` | The cron secret is compared with `!==`, which is not constant-time. | Share a `safeEqual()` built on `timingSafeEqual` with `verifyCallbackToken`, and whitelist `job` before creating the admin client. |
| SEC-12 | `api/sesi/[id]/masuk/route.ts:18`, `0008:556`, `0036:28,87` | Join URLs are teacher-supplied and only need to start with `^https://`, so a learner can be redirected from the app domain to a phishing page. | Add a host allow-list regex (`zoom.us`, `meet.google.com`, `teams.microsoft.com`). |
| SEC-13 | `0011:403` | `rec_update` lets a learner overwrite submitted audio after grading (PLAUSIBLE: a trigger might block it). | Drop `rec_update`, since TUS needs only insert and select, or require that no submission row exists for the path. |
| SEC-14 | `next.config.ts`, `vercel.json` | No Content-Security-Policy. The other headers are good. | Nonce-based CSP in `proxy.ts`, or at least `default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'` plus Supabase in `connect-src`/`media-src`. The theme script needs a nonce. |
| SEC-15 | `belajar/actions.ts:69`, `integrations/templates.ts` | `full_name` is interpolated into email HTML, so a user can inject HTML into a consent email sent to an arbitrary address. | Escape `& < > " '` before interpolating. |
| SEC-16 | `api/ekspor/honor/route.ts:10`, `api/admin/pendaftaran/route.ts:7` | CSV formula injection through `display_name` and `title`. | Prefix cells that start with `= + - @` with `'`. |
| SEC-17 | `0007:339, 371` | The OTP comes from `random()`, which is not a CSPRNG. `EMAIL_TAKEN` allows account enumeration. | Use `gen_random_bytes` and return a generic message. |
| DB-16 | `seed.sql:3, 58-90` | Placeholder Qur'an text is the default source. Example prices conflict with the MVP price. The default `honor_schemes` row exists only in the seed, so without it `fn_generate_honor_statement` hits a NULL. | Move the honor scheme into a migration and add a launch-gate assertion against `PLACEHOLDER` sources. |
| DB-17 | `0003:112-126`, `0004:49-125` | Constraint gaps: `held` without `hold_expires_at`; no `total = subtotal - discount`; no timezone validation on `teacher_availability`. | `check (status <> 'held' or hold_expires_at is not null)`, `check (total_idr = subtotal_idr - discount_idr)`. |
| DB-18 | `0008:501, 554`; `0010:189, 282` | An unknown id leaves `v_x` null, so `v_x.teacher_id <> auth.uid()` is NULL and the authorization check does not raise. | `if not found then perform nhw_raise('NOT_FOUND', …)`, and use `is distinct from`. |
| DB-19 | `0008:168-170` | Group classes never move to `completed` automatically (PLAUSIBLE). | In the daily sweep, set `running → completed` when no live session has `end_at > now()`. |
| DB-20 | `0003:80`, `0004:51`, `0019:160, 398-420` | `classes.code` and `orders.number` are short md5 or hex strings with no retry on collision. The join code is 32 bits with no attempt throttle (the feature is off). | Use `gen_random_bytes` codes, retry on conflict, and count attempts. |
| QUAL-10 | `privasi/actions.ts:27`, `(auth)/actions.ts:123` | `timezone` is not validated. A bad value makes `Intl.DateTimeFormat` throw on every page for that user. | Validate with `new Intl.DateTimeFormat(undefined, { timeZone })` in a try block, and fall back to `DEFAULT_TZ` in the formatters. |
| QUAL-11 | `admin/actions.ts`, `admin/konten/actions.ts`, `admin/pengajar/actions.ts`, `pengajar/actions.ts`, `lib/enrollment.ts`, `lib/table-params.ts` | The `rpc` wrapper, the `str`/`opt`/`ok` helpers, three audit wrappers (`audited`, `done`, `audit`) and `one()` are duplicated. Schedule parsing is copied four times. | Create `src/lib/action-utils.ts` with `rpcAction`, `str`/`opt`, `audit`, `parseSchedule`. |
| QUAL-12 | `admin/pengajar/actions.ts:48-60` | The photo is uploaded to `public-media` before validation, which leaves orphan public objects. | Validate first, use a stable path `teachers/${id}.${ext}`, and remove the file if the DB update fails. |
| QUAL-13 | `lib/auth.ts:29-36` | `select("*")` runs on every request, and a transient error is treated as logged out. | Select only the `Profile` columns, and log the error and distinguish it from "no session". |
| QUAL-14 | `api/sesi/[id]/masuk/route.ts:12`, `lib/format.ts:25-31` | `friendlyError(null)` logs `[unexpected] null`. `ageFromYm` uses server-local date getters. | Pass a fallback message, and use `getUTC*` or `nowMs()`. |
| FE-05 | `components/competency-radar.tsx:18-27, 43` | SVG coordinates are not rounded, which risks a hydration mismatch and breaks the repo rule. The CSS `transition` on `points` does nothing. | Round with `n.toFixed(2)`, and animate with WAAPI if needed. |
| FE-06 | `belajar/lesson/[id]/lesson-client.tsx:11-22, 48` | `markLesson` fires on every `timeupdate` (about 4 per second) past 90% until the response arrives, and its `.then` has no `.catch`. | Use a `sent90` ref and add `.catch`. Set done only when `r.ok`. |
| FE-07 | `pengajar/koreksi/[id]/review-form.tsx:43-60`, `annotated-player.tsx:19-39` | Annotations use index keys and are re-sorted, so the open recorder attaches to the wrong row. Player state is not reset when `src` changes. | Use `crypto.randomUUID()` ids created in the handler, and reset state at the top of the effect. |
| FE-08 | `components/term.tsx:24-26` | Focus or hover opens the tooltip, then the click toggles it closed, so it never appears on touch. | Make click only open it, and close it on Escape or an outside click. |
| FE-09 | `components/table-toolbar.tsx:27-32` | The debounced search closes over a stale `sp`, so a filter change within 350 ms is lost. `q` is not resynced on back navigation. | Keep `sp` in a ref, and resync `q` from the URL. |
| FE-10 | `(site)/layout.tsx:41-48` | The `<details>` mobile menu stays open after navigation and has no Escape handling. | Use a small client component that closes on `usePathname()` change. |
| FE-11 | `components/lesson-explorer.tsx:25, 58-65` | The whole curriculum is serialized to the client and rendered again in a hidden duplicate DOM. Tab panels lack `id` and `aria-labelledby`. | Keep the static text in a server component and pass only the active level. Link the tab ids. |
| FE-12 | `data-table.tsx:21`, `audio-player.tsx:13, 24`, `recorder.tsx:213`, `signup-form.tsx:10` | Minor a11y and robustness issues: the scroll region is not focusable; `void a.play()` swallows errors; the timer has a per-second `aria-live`; the year is computed at module scope. | Add `role="region" tabIndex={0}` and `.catch(() => setPlaying(false))`, announce only state changes, and compute the year inside the component. |
| TS-02 | `tsconfig.json` | Strict mode is on, but there is no `noUncheckedIndexedAccess` or `noFallthroughCasesInSwitch`. | Enable both, then fix the resulting `getAll()[i]` sites. |
| TS-03 | `lib/integrations/notify.ts:9, 27`, `xendit.ts:28, 59` | There is no fetch timeout, so one slow provider blocks the cron run until `maxDuration` (60 s). External responses are cast, not validated. | `signal: AbortSignal.timeout(10_000)` and zod-parse the Xendit responses. |
| PERF-03 | `admin/actions.ts:283-290` | `generateHonor` runs one RPC per teacher in sequence and aborts partway on the first error. | Run in parallel chunks, or use one `fn_generate_honor_all(p_month)` RPC, and report created, locked and failed counts. |
| PERF-04 | `lib/settings.ts` | Each setting read is its own round trip (`startPayment` makes two in sequence). | Add `settings(sb, keys[])` that reads with one `.in("key", keys)`. |
| TEST-06 | `lib/errors.ts`, `lib/table-params.ts`, `lib/settings.ts`, `lib/integrations/*` | Pure logic has no unit tests, including the sort whitelist that guards against `?sort=` injection. | Table-driven unit tests, plus a test that simulation mode makes no network call. |
| ARCH-02 | `package.json` (`nahwa-institute`), `lib/env.ts:20, 23` | Leftovers from the old brand and dummy fallbacks. | Rename the package, and remove fallbacks that would ship as visible defaults. |

---

## 4. Recommended Remediation Roadmap

### Phase 0 — Quick wins (≈ 1–2 days, mostly one-line or one-migration fixes)
1. **SEC-01**: drop the teacher branch from `profiles_read`, and add a regression test.
2. **SEC-02**: add the `safeNext()` helper and use it in all three redirect sites.
3. **SEC-04**: gate `paymentsSimulated` and `payment.bypass` on non-production.
4. **SEC-03, part 1**: use `requireRole("finance")` in `api/ekspor/honor`.
5. **DB-01, DB-05**: fix the capacity-trigger early return and the status guard in `svc_apply_payment`.
6. **QUAL-01**: check `{error}` in `startPayment`, and guard `expires_at`.
7. **QUAL-02**: add the `localToIso()` helper and apply it to the five date sites.
8. **SEC-09, SEC-11**: zod-parse the webhook body and use a constant-time cron compare.
9. **TEST-02**: add a minimal GitHub Actions CI job (lint, typecheck, test, build, CRLF check).

### Phase 1 — Short-term (≈ 1–2 weeks)
1. **SEC-03, part 2**: aal2 enforcement inside the staff SQL helpers, with tests.
2. **DB-02, DB-06, DB-07, DB-08**: harden the payment, refund, honor and promo state machines, each with table-driven tests (**TEST-04**).
3. **SEC-05, SEC-07, SEC-08**: tighten the content-asset RLS, revoke or guard the helpers, and audit `policy_settings`.
4. **TEST-01, TEST-03**: route and proxy unit tests, and the RLS negative sweep including storage.
5. **QUAL-03, QUAL-04, QUAL-05, QUAL-06, QUAL-09**: error handling in actions and cron.
6. **FE-01, FE-02, FE-04**: recorder teardown, form value retention, MFA effect cleanup.
7. **SEC-06, SEC-10**: rate limits on OTP, email and auth; demo-user and redirect hygiene before public launch.
8. **DB-11**: add the missing indexes, then run the Supabase advisors.

### Phase 2 — Long-term refactors
1. **TS-01**: generate and commit `database.types.ts`, type both clients, and remove the `as unknown as` casts step by step. Add a CI check for stale types.
2. **QUAL-08, QUAL-11**: a shared `form.ts` and `action-utils.ts` (zod schemas, `rpcAction`, `parseSchedule`, audit). Migrate the action files one area at a time.
3. **QUAL-07**: move multi-step admin writes into transactional RPCs (`rpc_admin_create_group_class`).
4. **DB-03**: per-learner advisory locks and a ledger invariant trigger **before** turning on `feature.private_credits`.
5. **DB-09, DB-10, DB-12**: set-based slot generation, sargable range queries, `(select auth.uid())` across RLS.
6. **DB-13**: move sweeps and the notification sender to `pg_cron` (hourly), since the Vercel Hobby cron is daily only.
7. **DB-14**: a `_patch_fn` helper for every future function patch, plus a test that fingerprints function bodies.
8. **ARCH-01, SEC-14**: startup env validation, `.env.example`, nonce-based CSP.
9. **TEST-05**: test isolation through SAVEPOINT and a fixed clock. Add Playwright smoke tests for sign-up, checkout simulation and joining a session.

---

## 5. What's Working Well

- **Business rules live in the database.** Capacity triggers, the `teacher_no_overlap` exclusion constraint, the class state machine, the append-only audit log (statement-level, which also covers truncate), the publish gate through `rpc_review_lesson`, and maker-checker constraints (refunds, honor adjustments, exam approval) cannot be bypassed by a buggy UI.
- **Least-privilege baseline.** RLS is enabled on every table through a loop in `0011`, anon is revoked from all tables, and table writes go only through RPCs. `svc_*` and cron functions are revoked from `public`, `anon` and `authenticated`. Nearly every `security definer` function sets `search_path = public`.
- **Payment idempotency on the happy path.** There is a unique `webhook_events(gateway, event_key)`, an order row lock, an amount-mismatch audit, `credit_ledger_purchase_once` and a unique key on `payments`. The webhook token check is constant-time and fails closed.
- **Media security.** The user client (RLS or `can_access_submission`) authorizes the request before the service role signs a 120-second URL with `no-store`. Buckets are private, with per-user folders and MIME and size limits.
- **Live links never reach the HTML.** They go only through the audited, time-windowed `rpc_get_join_url` route, with `Referrer-Policy: no-referrer`.
- **Service-role discipline.** `createAdminClient` is `server-only`, does not persist a session, and is used only for webhook, cron, `svc_*`, signed URLs and auth admin calls, always after authorization.
- **Safe dynamic queries.** `table-params.ts` whitelists sort and filter keys and clamps page and size. `rpc_admin_users` uses a whitelisted `ORDER BY`. Dynamic SQL in migrations uses only `format('%I')`.
- **Error contract.** The `NHW_<KODE>` codes plus `friendlyError()` give consistent Indonesian messages and never leak raw database errors.
- **The database test harness.** PGlite with every migration and RLS-on `db.as()`, with no Docker needed. Tests assert specific error messages, and feature flags are tested in both states (`createDb({ family: false })`).
- **Next.js 16 compliance.** Cache Components use correct Suspense boundaries, `PageProps` and `RouteContext` are typed, `"use client"` stays at the leaves, `ThemeToggle` uses `useSyncExternalStore`, and `LessonExplorer` implements the full ARIA tab pattern.
- **Feature flags for MVP scope.** One module (`features.ts`) plus DB switches lets the team hide whole product areas without deleting code. Both layers must agree.
- **Security headers.** HSTS with preload, nosniff, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy` (microphone only) are set in `vercel.json`. No secrets or `.env` files are committed, and `npm audit` is clean.
- **Documentation.** `CLAUDE.md` records non-obvious decisions (CRLF patch risk, deploy quirks, MVP switches), and PRD IDs are referenced in code comments.
