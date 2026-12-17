# Nahwa — Platform belajar ngaji online.

Implementasi PRD v2 (`PRD_Nahwa_Institute_LMS_v2.md`): talaqqi digital untuk remaja (13–17) & dewasa (18+), dengan kelas kelompok 5–10 peserta, privat 1-on-1, setoran rekaman, koreksi rubrik, portal wali, pembayaran, honor, dan safeguarding..

**Stack:** Next.js 16 (App Router, Cache Components, Turbopack) · Supabase (Postgres + RLS, Auth, Storage, TUS resumable upload) · Vercel (hosting, Cron) · Xendit (QRIS/VA/e-wallet) · Resend (email) · WhatsApp Business API (BSP).

## Arsitektur singkat

| Lapisan | Lokasi | Catatan |
|---|---|---|
| Skema, RLS, aturan bisnis | `supabase/migrations/*.sql` | Logika kritis (kapasitas, overlap pengajar, kredit, kelulusan, maker-checker, audit) ditegakkan **di database** lewat constraint, trigger, dan RPC `security definer`. |
| Uji acceptance (§18) | `tests/db/*.test.ts` | Menjalankan semua migrasi di PGlite (Postgres WASM) — tanpa Docker. `npm test` |
| Server actions & halaman | `src/app/**` | `(site)` publik · `(auth)` daftar/masuk/MFA · `(app)` peserta, wali, pengajar, musyrif, admin, privasi |
| Integrasi | `src/lib/integrations/*` | Xendit, email, WhatsApp, abstraksi penyedia live (Zoom/Meet) |
| Job terjadwal | `src/app/api/cron/[job]` + `vercel.json` | notifikasi, housekeeping (kursi ditahan, NOT_MET, SLA), retensi, honor |

Prinsip keamanan: least privilege di RLS; link meeting tidak pernah dirender (rute `/api/sesi/:id/masuk` mengecek akses, mencatat `LIVE_LINK_ACCESSED`, lalu redirect); semua aset privat via signed URL 120 detik; kunci jawaban kuis tidak pernah ke klien; audit log append-only; MFA TOTP wajib untuk admin/finance/musyrif/privacy admin.

## Menjalankan lokal

```bash
npm install
cp .env.example .env.local          # isi kredensial Supabase
npm test                            # 23 uji DB (PGlite)
npm run dev
```

Opsi database lokal penuh (butuh Docker): `npx supabase start && npx supabase db reset`.
Tanpa kunci Xendit, checkout memakai **mode simulasi** (`/checkout/simulasi`). Tanpa kunci email/WhatsApp, pesan dicatat ke log (termasuk kode OTP di mode dev).

## Deploy: Supabase

1. Buat project Supabase (region **Singapore**, `ap-southeast-1`).
2. `npx supabase link --project-ref <ref>` lalu `npm run db:push` (menerapkan semua migrasi), kemudian jalankan `supabase/seed.sql` di SQL Editor.
3. **Auth → Providers:** aktifkan Email (confirm email ON) dan Google (client ID/secret dari Google Cloud).
4. **Auth → URL Configuration:** Site URL = domain produksi; Redirect URLs: `https://<domain>/auth/callback` dan `https://*-<tim>.vercel.app/auth/callback` untuk preview.
5. **Auth → MFA:** aktifkan TOTP.
6. **Auth → SMTP:** gunakan SMTP sendiri (mis. Resend) agar email verifikasi tidak terkena limit bawaan.
7. Buat super admin pertama setelah mendaftar lewat aplikasi:
   ```sql
   insert into user_roles (user_id, role) select id, 'super_admin' from profiles where email = '<email-anda>';
   insert into user_roles (user_id, role) select id, 'admin' from profiles where email = '<email-anda>';
   ```

## Deploy: Vercel

1. Import repo ke Vercel (framework Next.js terdeteksi otomatis). Pasang integrasi **Supabase** dari Vercel Marketplace agar `NEXT_PUBLIC_SUPABASE_URL`, kunci publishable/anon, dan secret/service role terisi otomatis.
2. Tambahkan env lain dari `.env.example`: `NEXT_PUBLIC_SITE_URL`, `CRON_SECRET`, `XENDIT_SECRET_KEY`, `XENDIT_CALLBACK_TOKEN`, `RESEND_API_KEY`, `EMAIL_FROM`, `WHATSAPP_API_URL`, `WHATSAPP_API_TOKEN`, `NEXT_PUBLIC_ADMIN_WHATSAPP`.
3. Di dashboard Xendit, set Invoice callback URL ke `https://<domain>/api/webhooks/xendit`.
4. Cron di `vercel.json` memakai jadwal per 5/15 menit → **butuh plan Vercel Pro**. Di Hobby, ubah ke harian atau gunakan `pg_cron` Supabase yang memanggil endpoint yang sama.
5. Region fungsi diset `sin1` (Singapura) agar dekat dengan database.

## Cakupan PRD

**Sudah diimplementasikan (P0 R1):** age gate (<13 ditolak, di aplikasi & DB) · alur wali (wali membuat profil remaja + undangan, atau remaja daftar → `PENDING_GUARDIAN` → persetujuan via tautan email, OTP WhatsApp wali, persetujuan berversi, pencabutan) · tes penempatan (rekam bertingkat, antrian penilaian, rubrik, rekomendasi level) · katalog berfilter · kelas kelompok (siklus DRAFT→OPEN→CONFIRMED/NOT_MET→RUNNING→COMPLETED, kapasitas keras 10, kursi ditahan 30 menit, generator sesi + libur, pindah kelas, substitusi, enroll manual beralasan) · privat (kredit FIFO berkedaluwarsa, slot ketersediaan, cuti, batas sesi/hari, jadwal tetap, kebijakan batal 12 jam, ledger) · aturan sesama jenis & safeguarding pengajar · anti double-booking (exclusion constraint) · sesi live (link tersembunyi, jendela 15 menit, audit) · presensi oleh pengajar · learning room (video/audio + A-B repeat + kecepatan, PDF, viewer Al-Qur'an RTL ukuran dapat diatur, kuis dinilai server, auto-complete ≥90%) · setoran (MediaRecorder Opus/WebM + fallback MP4 Safari, batas durasi, rekam ulang, unggah resumable TUS) · koreksi (waveform, komentar bertanda waktu, balasan audio, rubrik, Perlu Ulang/Diterima, SLA + eskalasi) · progres dua sumbu (Keterlibatan vs Penguasaan) · ujian level → persetujuan musyrif (berbeda dari penilai) → syahadah + QR verifikasi publik · gradebook · catatan pengajar · pesan peserta↔pengajar saja + ringkasan wali · portal wali · pembayaran Xendit + webhook idempoten + invoice · refund maker-checker · honor otomatis + review pengajar + persetujuan finance + penyesuaian berlapis + ekspor CSV · dashboard mutu musyrif · alur review konten (musyrif → Dewan Pembina → terbit, berversi) · kebijakan configurable · laporan funnel/operasional/belajar · Pusat Privasi (persetujuan berversi, promosi terpisah, permintaan subjek data, logout semua perangkat) · laporan safeguarding · audit log · job retensi.

**Sebagian / perlu tindak lanjut:**
- Normalisasi audio di server (FR-STR-04) dan pemindaian file unggahan: belum ada; disarankan Supabase Edge Function + ffmpeg/ClamAV, atau layanan pihak ketiga.
- Video streaming terkelola (§15): pemutar mendukung HLS Mux via `video_provider='mux'`; upload/transcode ke Mux belum diotomasi.
- Waitlist otomatis dengan penawaran berbatas waktu (P1), Zoom API & presensi otomatis (P1), sinkron kalender .ics (P1), transisi usia 18 (P1), survei kepuasan otomatis setelah sesi ke-4 (aksi tersedia, pemicu UI belum), rekonsiliasi harian (P1).
- Teks Al-Qur'an di seed adalah **placeholder**. Wajib diganti dengan teks MSI resmi dan dikonfirmasi ke LPMQ (L6); font LPMQ diletakkan di `public/fonts/`.
- Dokumen kebijakan di `policy_documents` masih DRAF — finalisasi oleh legal (L3), DPIA (L4), klasifikasi PP Tunas (L5).
- Template WhatsApp (`setoran_dikembalikan`, `pengingat_sesi_h1`, `pengingat_sesi_1jam`, `hasil_tes_penempatan`, `kode_verifikasi`, `persetujuan_wali`) harus didaftarkan & disetujui di BSP.
