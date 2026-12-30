# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

ilmuone (sebelumnya "Nahwa"; nama internal repo/DB masih `nahwa`/`nhw_`) — LMS belajar Al-Qur'an & dasar agama Islam. Segmen: **anak 3–6** (tanpa login, profil dikelola orang tua), **remaja 13–17** (akun bersama wali), **dewasa 18+**. Program: **Tahsin** (huruf → harakat → makhraj & sifat → tajwid per bab) dan **Pendidikan Agama Islam/PAI** (akidah-akhlak, fiqh ibadah & muamalah, hafalan & doa harian, Qur'an-hadits tematik, kisah nabi & sejarah). Format: kelas kelompok, privat 1-1, privat keluarga, kelas instansi (kode gabung). UI, pesan error, dan komentar berbahasa Indonesia.

Referensi: `PRD_Nahwa_Institute_LMS_v2.md` (ID seperti `FR-STR-07`, `§8.3`, AC §18 dirujuk di komentar kode) — **sebagian sudah tidak berlaku** (PRD v2 masih "remaja & dewasa saja, tahfidz menyusul"); keputusan terbaru ada di `docs/` (mis. `docs/PLAN_Silabus_Mengajar.md`; **rencana MVP berjalan: `docs/PLAN_MVP_Silabus_Dewasa.md`**; **kurikulum dewasa: `docs/SILABUS_Dewasa.md`**) sampai PRD v3 terbit.

**Posisi brand (copy):** ilmuone adalah *platform belajar Al-Qur'an & Islam online* (janji brand: "Belajar Al-Qur'an dan Islam, lebih mudah dan terarah."), **bukan lembaga** (belum berbadan hukum). Di teks yang terlihat pengguna jangan pakai "Institute", "lembaga", "yayasan", "Dewan Pembina/dewan ulama", "tersertifikasi/terakreditasi", atau "syahadah". Pakai: "ilmuone" (selalu huruf kecil), "tim ilmuone", "peninjau akhir / tim peninjau materi", "lolos seleksi bacaan & pelatihan mengajar", "sertifikat penyelesaian level". Klaim mutu harus faktual & berbasis proses. UI action-driven: tiap dashboard dibuka dengan `PrimaryAction` (satu aksi utama, tombol biru `cta`) lalu `ActionList`, dalam `DashboardGrid` (kolom utama + rail) dari `src/components/primary-action.tsx`.

**MVP: dewasa 18+ saja.** Semua copy & fungsi anak, remaja, dan wali disembunyikan (tidak dihapus) lewat `src/lib/features.ts` (`FAMILY_ENABLED`, env `NEXT_PUBLIC_FAMILY_ENABLED`) dan ditegakkan di DB oleh `feature.family` (0029); menyalakan lagi butuh keduanya. Copy/opsi baru tentang anak/remaja/wali wajib dibungkus `FAMILY_ENABLED`; query katalog publik memfilter `SEGMENTS`/`segmentOn`. Tes DB menyalakan `feature.family` secara default (`createDb({ family: false })` untuk kondisi MVP).

## Perintah

```bash
npm run dev                 # Next.js dev (Turbopack)
npm run build               # build produksi (butuh env NEXT_PUBLIC_SUPABASE_URL/PUBLISHABLE_KEY, nilai dummy cukup)
npm run lint                # eslint
npm run typecheck           # next typegen && tsc --noEmit (typegen wajib: PageProps/RouteContext digenerate)
npm test                    # vitest — menjalankan SEMUA migrasi di PGlite lalu uji acceptance
npx vitest run tests/db/acceptance.test.ts -t "refund"   # satu tes
```

**Line ending wajib LF** (`.gitattributes`). Beberapa migrasi mem-patch fungsi lama lewat `pg_get_functiondef(...)` + `replace(...)` teks multi-baris (mis. 0023, 0024); file SQL ber-CRLF (checkout Windows dengan `core.autocrlf=true`) membuat patch itu gagal ("patch … gagal") di tes maupun remote. Migrasi baru yang memakai pola ini harus `raise exception` bila teks tidak cocok.

Tes DB tidak butuh Docker: `tests/db/harness.ts` memuat stub skema `auth`/`storage` + peran `anon/authenticated/service_role`, menerapkan `supabase/migrations/*.sql` berurutan, dan menyediakan `db.as(userId, fn)` (RLS aktif) serta `db.signUp(email, meta)` (memicu trigger pendaftaran). Setiap perubahan migrasi harus lolos `npm test`.

## Next.js 16 — baca dulu

Lihat `AGENTS.md`: versi ini berbeda dari data latih. Rujuk `node_modules/next/dist/docs/`. Poin yang sudah berdampak di repo ini:
- `middleware` → **`src/proxy.ts`** (fungsi `proxy`).
- **Cache Components aktif** (`next.config.ts`). Data per-request (cookies/Supabase) di luar `<Suspense>` menggagalkan build. Layout `(app)`, `(site)`, `(auth)` membungkus konten dengan Suspense; komponen async baru yang fetch di halaman publik sebaiknya diberi Suspense sendiri.
- `params`/`searchParams` adalah Promise; pakai tipe global `PageProps<"/route">` dan `RouteContext<"/route">`.
- File `"use server"` hanya boleh mengekspor fungsi async (konstanta ke `src/lib/constants.ts`).
- Lint `react-hooks/purity` menolak `Date.now()` di render → pakai `nowMs()` dari `src/lib/format.ts`.

## Arsitektur

**Aturan bisnis ditegakkan di Postgres, bukan di aplikasi.** Aplikasi tipis; database adalah sumber kebenaran:
- Constraint/trigger: kapasitas kelas maks 10 + kursi ditahan (`enforce_class_capacity`), exclusion constraint `teacher_no_overlap` pada `sessions` (anti double-booking lintas kelompok & privat), transisi status kelas, age gate di `handle_new_user` (trigger `auth.users` → membuat `profiles`), audit log append-only, materi tidak bisa `published` tanpa `rpc_review_lesson`.
- Mutasi bermakna bisnis lewat RPC `security definer` (`rpc_*`) yang memeriksa otorisasi di dalam fungsi. Fungsi `svc_*` dan job cron (`fn_check_quota_deadlines`, `fn_release_expired_holds`, `fn_sla_sweep`, …) hanya untuk `service_role`.
- Baca via RLS (`0011_rls_storage.sql`) memakai helper `has_role`, `is_guardian_of`, `is_class_teacher`, `supervises_class`, `can_act_for`, `can_access_submission`, dll. (`0007_auth_helpers.sql`).
- Error RPC berformat `NHW_<KODE>: pesan` (`nhw_raise`); `src/lib/errors.ts#friendlyError` mengambil pesannya untuk UI.
- Kebijakan yang bisa diubah admin ada di tabel `policy_settings`, dibaca SQL via `public.setting(key)`.

Konsep model yang tidak terlihat dari satu file:
- **Silabus** (`syllabus_topics`, 0022): pohon pilar → komponen → subkomponen → topik, lintas level. Topik ditautkan ke rencana sesi level (`level_session_plan_topics`), disalin ke kelas (`class_session_plan_topics`), dan ke materi (`lesson_topics`). Cakupan: `rpc_syllabus_coverage`, `rpc_class_syllabus_progress`. Halaman publik membaca silabus dari DB (`src/lib/syllabus.ts`, cadangan statis).
- **Kompetensi multi-domain** (0023): `competencies.domain` (tilawah/hafalan/pemahaman/praktik/adab) + `parent_id` (bab tajwid `tj_*` di bawah `tajwid`; skor induk = **min** sub yang dinilai). Sumber skor rubrik: setoran, ujian, **live** (`rpc_score_live`), **kuis** (trigger → domain pemahaman). Adab tidak boleh jadi syarat lulus kelas anak.
- **Hafalan** (0024): `memorization_items` (juz 30, surat pilihan, doa — doa wajib bersumber, `text_reviewed_at` = sudah ditinjau) × `memorization_progress` (belum/proses/lancar/mutqin) + `memorization_log`. Peserta/orang tua hanya "proses"; lancar/mutqin oleh pengajar (`rpc_set_memorization_status`) atau otomatis saat setoran tertaut item Diterima.
- **Setoran per program**: `programs.recitation_enabled` (null = ikut `feature.recitation`) → `recitation_enabled_for(class)` / `recitation_available_for(user)`; jangan cek `feature.recitation` langsung di UI.
- **Silabus dewasa** (0028 & 0030, `docs/SILABUS_Dewasa.md`): Tahsin level 21–26 & Agama Islam 21–26 (Pemula/Menengah/Akhir, masing-masing kelas 1 & 2; 4–8 pertemuan, 60 menit, 4–10 peserta), menggantikan Tahsin 11–14 dan PAI 11–18 (diarsipkan bila belum dipakai kelas). Capaian & syarat lulus per bidang di `levels.outcomes` ("8 dari 10", praktik, target hafalan); pengajar mencatat via `rpc_record_outcome_check` (hasil terbaru berlaku), lalu `rpc_submit_level_completion` → persetujuan musyrif (`level_exams` tanpa rekaman). Level yang punya capaian tidak bisa lulus tanpa semua capaian lulus. Kelas privat juga menyalin rencana sesi level.
- **Saklar MVP** (0031, `docs/PLAN_MVP_Silabus_Dewasa.md`): `feature.memorization`, `feature.private_group` (keluarga/instansi/kode), `feature.private_credits` (kredit & booking mandiri) semuanya mati; padanan UI di `src/lib/features.ts` (`MEMORIZATION_ENABLED`, `PRIVATE_GROUP_ENABLED`, `PRIVATE_CREDITS_ENABLED`). Menyalakan butuh env **dan** `policy_settings`. Pembayaran `payment.mode="manual"`: order pending → `rpc_confirm_manual_payment` (admin/finance, bukan order sendiri). Privat dijual per level 21–26; setelah lunas admin memanggil `rpc_admin_open_private_class` (`classes.source_order_id`). Harga bawaan `pricing.group_per_session` / `pricing.private_per_session`. Topik yang diajarkan di level terbit: `rpc_taught_topics` (0032).
- **Trial kelas** (0035 & 0036): langkah pertama yang disarankan, tidak wajib. Trial = kelas `private` dengan `classes.purpose = 'trial'` + baris `trials` (`pending_payment/scheduled/completed/no_show/cancelled/expired`), seluruhnya lewat `rpc_trial_slots` → `rpc_book_trial` → konfirmasi bayar → `rpc_submit_trial_result` (saran kelas + catatan, **tanpa rubrik**). Daftar kelas biasa wajib memfilter `purpose = 'regular'`. Link Zoom tetap per pengajar di `teacher_meeting_rooms`; pengajar tanpa link tidak muncul di jadwal. Harga = produk `kind = 'trial'`, honor = `honor.trial_per_session` (bawaan 0). Cron hanya harian, jadi penahanan jadwal juga dilepas saat RPC trial dipanggil. Tes penempatan rekaman dimatikan (`feature.placement_test`).
- **Silabus publik** (0034): `rpc_public_syllabus()` → `getCurriculum()` (`src/lib/curriculum.ts`) untuk `LessonExplorer` di beranda dan `/program/[program]/[kelas]`. `policy_settings` tidak terbaca anon, jadi harga publik selalu lewat RPC. Poin "Yang kamu latih" = `level_session_plans.objectives`; drafnya di `docs/SILABUS_Dewasa.md` §5.1, jangan di-seed sebelum disetujui peninjau. Teks publik: "dewasa", bukan "18+". `/program` disusun program → Pemula/Menengah/Akhir → kelas, dengan filter (`class-filter.tsx`); **silabus lengkap tiap kelas selalu tampil** walau jadwalnya belum dibuka. Gambar tiap pertemuan: `LessonArt`/`Scene` (`src/components/scenes.tsx`), dipetakan dari judul di `src/lib/lesson-visuals.ts`; jangan menggambarkan nabi, malaikat, atau wajah.
- Data demo: `supabase/demo/demo_reset.sql` (cadangkan ke skema `demo_backup` + hapus, menolak bila ada akun asli) lalu `demo_seed.sql` (12 kelas, satu per level; satu trial per status).
- PAI berjenjang: anak level 1–4 (kurikulum standar tampil dengan judul). Remaja boleh memakai kurikulum standar dewasa (`curriculum.minor_follows_adult`). Ringkasan mingguan orang tua: `svc_enqueue_guardian_weekly` (dari cron housekeeping, hari = `report.guardian_weekly_dow`).
- `profiles` 1:1 dengan `auth.users`. Peran di `user_roles` (`super_admin` otomatis lolos cek `admin`).
- **Privat dimodelkan sebagai `classes` berformat `private` (kapasitas 1)**, sehingga sesi, setoran, presensi, honor memakai jalur yang sama dengan kelas kelompok. Booking privat membuat `sessions` + `bookings` + mutasi `credit_ledger`.
- `credit_ledger`: baris grant (`grant_id` null, punya `expires_at`) dan konsumsi/pengembalian yang merujuk grant (FIFO kedaluwarsa terdekat).
- Progres dua sumbu (Keterlibatan vs Penguasaan) dihitung `fn_class_progress` — jangan digabung jadi satu angka (PRD §8).
- Remaja: status `pending_guardian` sampai `guardian_links` aktif dengan `consent_records`; `account_active()` memblokir transaksi/unggah sebelum itu.
- Link meeting di `session_meeting_links` tanpa policy select; hanya keluar lewat `rpc_get_join_url` (cek jendela waktu + audit `LIVE_LINK_ACCESSED`) melalui rute redirect `src/app/api/sesi/[id]/masuk`.

**Klien Supabase** (`src/lib/supabase/server.ts`): `createClient()` = sesi pengguna (RLS). `createAdminClient()` = service role — hanya untuk webhook, cron, `svc_*`, dan membuat signed URL **setelah** otorisasi dicek dengan klien pengguna (lihat `src/app/api/media/[kind]/[id]`). Otorisasi halaman: `requireViewer()` / `requireRole()` di `src/lib/auth.ts`; staf (admin/finance/musyrif/privacy_admin) wajib sesi `aal2` (MFA TOTP) — dicek di `proxy.ts` dan `requireRole`.

**Struktur rute** (`src/app`): `(site)` publik, `(auth)` daftar/masuk/onboarding/MFA, `(app)` area login per peran (`belajar`, `wali`, `pengajar`, `musyrif`, `admin`, `privasi`, `pesan`); tiap area punya `actions.ts` (server actions yang memanggil RPC). `api/webhooks/xendit` (idempoten via `svc_apply_payment`), `api/cron/[job]` (dilindungi `CRON_SECRET`), `api/media` (signed URL 120 dtk).

**Storage**: bucket privat `recitations` (path wajib `{user_id}/{submission_id}.{ext}`, unggah resumable TUS dari `src/components/recorder.tsx`), `review-audio`, `content`; `public-media` publik.

**Integrasi** (`src/lib/integrations`): Xendit Invoice (tanpa `XENDIT_SECRET_KEY` → mode simulasi `/checkout/simulasi`), Resend, WhatsApp Cloud API, abstraksi penyedia live (manual/Zoom). Tanpa kredensial, email/WA hanya di-log. Outbox notifikasi = tabel `notifications`, dikirim cron.

**Pola UI**: tabel admin memakai `DataTable` + `TableToolbar` (`src/components/data-table.tsx`, `table-toolbar.tsx`) dengan parameter server-side dari `src/lib/table-params.ts` (`?q=&page=&size=&sort=&dir=` + filter whitelist; pengguna lewat `rpc_admin_users`). Halaman padat dipecah dengan `Tabs` link-based (`?tab=`) dan `Stepper` (`src/components/tabs.tsx`); peserta melihat satu aksi utama (`PrimaryAction`) dan `BottomNav` di mobile. Opsi katalog (durasi sesi privat/kelompok) dibaca dari `policy_settings` via `settingNumbers()` (`src/lib/settings.ts`) — jangan hardcode. Katalog harga/paket/promo/level di `admin/katalog`.

**Anti-slop**: sebelum mengubah UI atau copy, baca skill `antislop` di `.claude/skills` dan bagian "Arah desain & aturan anti-slop" di `docs/DESIGN_SYSTEM_ilmuone.md`.

**UI**: design system ilmuone (board Brand Identity System + Master Asset Library) — lihat `docs/DESIGN_SYSTEM_ilmuone.md`. Tailwind v4 dengan token di `src/app/globals.css` (primitif board Deep Navy `#172B4D`, Knowledge Blue `#1E5AA8`, Gold `#D4AF5A`, Warm Cream `#F8F4E8`, Soft Blue `#EAF2FF`, neutral stone `#6B7280` → token semantik `ink`, `brand`, `cta`, `accent`, `sand`, `ok/warn/danger/info` (teks = turunan gelap AA; `*-line` = hex board), `--cat-*` per kategori; mode gelap via `html[data-theme]` + `ThemeToggle`; di dalam `bg-deep` token `--cta`/logo otomatis versi reverse). Halaman tidak boleh hardcode hex. Font Manrope (judul) + Inter (isi). Skala radius Tailwind dipetakan ulang (`rounded-lg` 8px tombol/input, `rounded-2xl` 12px, `rounded-3xl` 16px); kontainer `max-w-7xl px-4 sm:px-6 lg:px-8`. Biru `cta` hanya untuk satu aksi utama per layar (aksi kuat lain = `primary` navy); emas `accent` dekoratif (jangan untuk teks di latar terang). Primitif di `src/components/ui.tsx` (`buttonClass`, `Field`, `Switch/Checkbox/Radio`, `Avatar`, `Notice`, `Empty`/`ErrorState`/`SuccessState`/`OfflineState`, `Skeleton`, `Stat`, `Tag`); logo & ikon (`Logo`, `LogoMark`, `<Icon name>` registry) di `src/components/icons.tsx`; motif `motifs.tsx`; `CategoryBadge`/`categoryFor` di `category.tsx`; `CourseCard`/`LessonList`/`ProgressRing` di `learning.tsx`; `AyatCard`/`HadisCard`/`DoaCard` di `content.tsx`; ilustrasi SVG di `illustrations.tsx`; aset statis di `public/brand/`. Jangan mengarang metadata (rating, "Populer") — prop opsional kosong = tidak tampil. Ayat memakai `.quran` (RTL, font MSI/LPMQ placeholder); doa/hadis memakai `.arabic` (Amiri); keduanya wajib menyertakan sumber. Komponen client yang menghitung geometri (SVG) harus membulatkan angka agar tidak hydration mismatch.

## Deploy

- Supabase project `belajarislam` (ref `jtnplnwzcgklbeypgoer`, region Tokyo). Migrasi baru: tambah file `supabase/migrations/2026…_nama.sql`, lalu terapkan ke remote (MCP `apply_migration` atau `npm run db:push`). Jalankan advisor keamanan setelah DDL.
  - Riwayat migrasi remote diisi lewat MCP, sehingga versinya timestamp waktu-terap (bukan nama file lokal `2026…0001`–`0025`). CLI lokal belum `supabase link`, jadi `db push`/`migration repair` tidak dipakai; cek keberadaan objek (fungsi/tabel) di remote, bukan mencocokkan versi.
  - Data seed (`supabase/seed.sql`, bagian idempoten) dijalankan terpisah via `execute_sql`, bukan sebagai migrasi.
- Vercel project `belajarislam` (tim `originem`, plan Hobby, region `hnd1`) → https://belajarislam-five.vercel.app. Cron di `vercel.json` harus harian (batas Hobby). Deploy dari git push selalu `BLOCKED` (email author commit tidak terhubung ke akun Vercel); deploy produksi = push ke `master`, lalu MCP `create_deployment` dengan `gitSource` github `topazirconoriginem-byte/belajarislam` + sha commit tersebut, `target: production`. Terapkan migrasi ke Supabase **sebelum** deploy kode yang memakainya.
- Env Vercel saat ini hanya Supabase URL/publishable/secret, `CRON_SECRET`, `NEXT_PUBLIC_ADMIN_WHATSAPP`; `NEXT_PUBLIC_SITE_URL` tidak diset, jadi `env.siteUrl()` jatuh ke `VERCEL_PROJECT_PRODUCTION_URL`. Integrasi lain berjalan dalam mode simulasi/log.
- Login Google (`signInWithGoogle` → `/auth/callback`): provider diaktifkan di Supabase Dashboard (Auth → Providers → Google, redirect URI Google `https://jtnplnwzcgklbeypgoer.supabase.co/auth/v1/callback`) dan `…/auth/callback` produksi harus ada di Redirect URLs. `supabase/config.toml` hanya berlaku lokal. Pengguna Google masuk tanpa tanggal lahir → `handle_new_user` membuat profil belum lengkap → `/onboarding` (lihat `tests/db/oauth.test.ts`).
- Teks Al-Qur'an di `supabase/seed.sql` masih placeholder — wajib diganti teks Mushaf Standar Indonesia resmi (PRD §13.1).
