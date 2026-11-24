# PRD — Nahwa Institute: Platform Belajar Al-Qur'an Online (LMS)

**Document:** Product Requirements Document
**Version:** 2.0 — Full LMS, Remaja & Dewasa
**Date:** 17 November 2026
**Status:** Draft for product, engineering, curriculum & compliance alignment
**Supersedes:** PRD v1.0 (16 November 2026)

> **Catatan 25 Nov 2026 — sebagian tidak berlaku.** Sejak migrasi 0017–0025 platform juga melayani anak 3–6 tahun (profil dikelola orang tua), program Pendidikan Agama Islam berjenjang, pelacak hafalan (juz 30, surat pilihan, doa harian), paket keluarga/instansi, dan setoran per program. Lihat `docs/PLAN_Silabus_Mengajar.md` dan `CLAUDE.md` sampai PRD v3 terbit.

> Nama "Nahwa Institute" adalah nama kerja. Brand final tetap menjadi keputusan terbuka (lihat §21).

> **Pembaruan 23 Nov 2026:** brand di produk memakai **"Nahwa — platform belajar ngaji online"**, bukan lembaga (belum berbadan hukum). Istilah kelembagaan di PRD ini (Dewan Pembina, lembaga, syahadah, sertifikasi) dipetakan di UI menjadi: peninjau akhir / tim peninjau materi, tim Nahwa, sertifikat penyelesaian level, lolos seleksi bacaan & pelatihan mengajar.

---

## 0. Ringkasan Perubahan v1 → v2

| Area | v1 | v2 |
|---|---|---|
| Segmen awal | Umum (semua usia, termasuk anak & B2B) | **Remaja (13–17) dan dewasa (18+)**. Anak <13 dan B2B di luar scope |
| Format belajar | Materi mandiri + live class Zoom | **Kelas kelompok (5–10 peserta)** dan **privat 1-on-1**, keduanya dengan materi mandiri |
| Inti pembelajaran | Video/PDF + link Zoom | **Talaqqi loop**: setoran bacaan → koreksi pengajar → rubrik → naik level |
| Progress | Persentase item yang ditandai selesai | **Dua sumbu terpisah**: Keterlibatan (aktivitas) dan Penguasaan (kompetensi berbasis rubrik) |
| Cakupan LMS | MVP minimal; quiz, assignment, sertifikat, attendance di P1 | **LMS lengkap**: kelas/rombel, penjadwalan & booking, presensi, setoran, penilaian, gradebook, sertifikat, portal wali, payment, honor pengajar |
| Pembayaran | Non-goal | **P0**: checkout via payment gateway berizin (QRIS, VA, e-wallet) |
| Pengguna di bawah umur | Disebut sebagai risiko masa depan | **P0**: akun wali, persetujuan wali, verifikasi usia, desain berisiko rendah, safeguarding |
| Pengajar | "Ustadz/ustadzah" generik | **Pengajar milenial & Gen Z** yang tersertifikasi, disupervisi musyrif, dengan kurikulum direview Dewan Pembina |
| Privasi | Bagian terbesar dokumen | Tetap wajib, tetapi diringkas ke kontrol yang benar-benar dibutuhkan, dan diperketat khusus untuk data anak |

---

## 1. Executive Summary

Nahwa Institute adalah platform belajar membaca Al-Qur'an online untuk **remaja dan dewasa**, dengan fokus awal pada **membaca dari dasar, tahsin, dan tajwid**.

Pembeda utamanya bukan sekadar "ada materi dan ada Zoom". Produk ini dibangun di sekitar **talaqqi digital**: setiap peserta membaca, didengar, dikoreksi, dan dinilai dengan rubrik yang konsisten. Dua format layanan disediakan:

1. **Kelas Kelompok** — 5 sampai 10 peserta per kelas, satu pengajar, jadwal tetap, teman seangkatan.
2. **Privat** — 1 peserta, 1 pengajar, jadwal fleksibel melalui booking.

Keduanya didukung oleh **LMS lengkap**: materi mandiri, setoran rekaman suara, penilaian, progress, sertifikat level, portal wali untuk remaja, pembayaran, dan perhitungan honor pengajar.

**Janji produk:**

> **Belajar ngaji dari nol, tanpa malu.**
> Dikoreksi langsung oleh pengajar sebaya yang kompeten, dengan materi yang direview ulama dan kemajuan yang terukur.

**Learning loop yang harus dibuktikan:**

> Discover → Daftar → Tes Penempatan → Pilih Format (Kelompok/Privat) → Bayar → Belajar Mandiri → Sesi Live → Setoran → Koreksi → Ujian Level → Naik Level

---

## 2. Keputusan yang Dikunci & Asumsi yang Masih Diuji

### 2.1 Dikunci untuk v2

| # | Keputusan |
|---|---|
| D1 | Segmen awal: remaja 13–17 tahun dan dewasa 18+ |
| D2 | Format: kelas kelompok 5–10 peserta, dan privat 1-on-1 |
| D3 | Platform dibangun sebagai LMS lengkap sejak rilis pertama |
| D4 | Pengajar: generasi milenial & Gen Z, tersertifikasi, disupervisi |
| D5 | Fokus kurikulum awal: membaca dari dasar, tahsin, tajwid. Tahfidz dan kajian menyusul |
| D6 | Layanan berbayar sejak peluncuran |

### 2.2 Asumsi berisiko yang tetap harus divalidasi

Karena platform dibangun penuh, validasi tidak boleh menunggu platform jadi. **Jalankan 1–2 cohort pilot secara manual (WhatsApp + Zoom + spreadsheet) selama masa pengembangan.** Hasilnya menjadi input langsung untuk prioritas fitur.

| # | Asumsi | Cara uji selama build | Ambang lolos |
|---|---|---|---|
| A1 | Calon peserta mau membayar | Pre-sale cohort pilot dengan DP | ≥20 pembayar |
| A2 | Rasa malu adalah hambatan utama | 15–20 wawancara mendalam | Muncul spontan di ≥50% wawancara |
| A3 | Peserta 30+ menerima pengajar yang lebih muda | Wawancara + respons terhadap profil pengajar | Tidak ada penolakan signifikan |
| A4 | Setoran rekaman + koreksi asinkron efektif | Rubrik awal vs akhir pada pilot | Skor rata-rata naik ≥1 tingkat rubrik pada ≥60% peserta |
| A5 | Peserta bertahan | Kehadiran minggu ke-4 | ≥60% |
| A6 | Wali mau mendaftarkan & membayar untuk remaja | Pre-sale ke orang tua | ≥10 pendaftar remaja |

---

## 3. Goals & Non-Goals

### 3.1 Goals

Platform harus:

- menjalankan kelas kelompok 5–10 peserta dan sesi privat end-to-end;
- menempatkan peserta di level yang tepat lewat tes penempatan;
- menyediakan materi mandiri (video, audio, PDF, teks Al-Qur'an);
- menerima setoran rekaman suara dan mengembalikan koreksi terstruktur;
- menilai kemampuan dengan rubrik yang konsisten antar pengajar;
- mengelola jadwal, booking, presensi, dan sesi live;
- menerbitkan sertifikat (syahadah) per level;
- menyediakan portal wali untuk peserta remaja;
- menerima pembayaran dan mengelola paket/kredit;
- menghitung honor pengajar dari aktivitas yang tercatat;
- memberi alat supervisi mutu kepada musyrif;
- memenuhi kewajiban perlindungan data dan perlindungan anak.

### 3.2 Non-Goals (rilis v2)

- Pengguna di bawah 13 tahun.
- Paket B2B (masjid, sekolah, perusahaan).
- Marketplace pengajar terbuka. Semua pengajar direkrut dan dikurasi oleh lembaga.
- Video conference buatan sendiri.
- Aplikasi native iOS/Android. Web app mobile-first dan PWA cukup.
- AI scoring bacaan / voice recognition.
- Forum publik, profil publik, atau fitur sosial terbuka.
- Gamifikasi kompleks (leaderboard publik, poin yang dibandingkan antar peserta).
- Langganan konten mandiri tanpa pengajar.
- Penghimpunan donasi di dalam platform.

---

## 4. Pengguna & Peran

### 4.1 Peserta Dewasa (18+)

- Usia produktif, sibuk, belajar dari ponsel.
- Dua tipe: **Pemula** (belum mengenal huruf hijaiyah) dan **Tahsin** (sudah membaca, tajwid dan makhraj belum benar).
- Butuh: tidak dipermalukan, jadwal fleksibel, kemajuan yang terasa.

### 4.2 Peserta Remaja (13–17)

- Akun dibuat dan dikelola **bersama wali**.
- Butuh: suasana yang tidak menggurui, sesi singkat, teman sebaya.
- Wajib: lingkungan berisiko rendah, tanpa kontak pribadi di luar platform.

### 4.3 Wali (Guardian) — peran baru

- Orang tua atau wali sah dari peserta remaja.
- Memberi persetujuan, membayar, melihat jadwal, kehadiran, dan ringkasan progres.
- Tidak dapat melihat isi rekaman setoran secara default kecuali remaja menyetujui. Keputusan final di §21.

### 4.4 Pengajar (Ustadz/Ustadzah)

- Milenial & Gen Z, lolos seleksi dan sertifikasi internal.
- Mengajar kelas kelompok dan/atau privat, mengoreksi setoran, mengisi rubrik, mencatat presensi.

### 4.5 Musyrif / Supervisor Pengajar — peran baru

- Pengajar senior yang menjaga mutu.
- Meninjau sampel koreksi dan rekaman sesi, melakukan kalibrasi rubrik, menangani eskalasi.

### 4.6 Dewan Pembina / Content Reviewer

- Ulama atau asatidz senior yang mereview dan menyetujui kurikulum serta materi.
- Menyetujui kelayakan pengajar baru (bersama musyrif).

### 4.7 Admin Operasional

- Mengelola program, kelas, jadwal, pendaftaran, pengguna, dan layanan pelanggan.

### 4.8 Finance

- Mengelola transaksi, refund, rekonsiliasi, dan pembayaran honor pengajar.

### 4.9 Privacy Admin & Super Admin

- Privacy Admin: permintaan subjek data, persetujuan, retensi, audit.
- Super Admin: konfigurasi sistem dan pengelolaan peran.

---

## 5. Model Pembelajaran (Inti Produk)

### 5.1 Struktur Kurikulum

```text
Program (mis. "Tahsin Al-Qur'an")
  └── Level (mis. Level 1 — Membaca Lancar)
        ├── Modul
        │     ├── Lesson mandiri (video, audio, PDF, teks Al-Qur'an, kuis)
        │     ├── Tugas Setoran (rekaman bacaan)
        │     └── Sesi Live (kelompok atau privat)
        └── Ujian Level (munaqasyah)
```

**Contoh jenjang awal** (isi final ditetapkan Dewan Pembina dan metode yang dipilih):

| Level | Nama | Fokus | Peserta tipikal |
|---|---|---|---|
| 0 | Pengenalan Huruf | Huruf hijaiyah, harakat, sambung huruf | Pemula total |
| 1 | Membaca Lancar | Bacaan bersambung, panjang-pendek dasar | Pemula yang sudah kenal huruf |
| 2 | Tajwid Dasar | Nun/mim sukun, mad, qalqalah | Sudah lancar, tajwid lemah |
| 3 | Tahsin Makharij & Sifat | Makhraj, sifat huruf, perbaikan detail | Ingin bacaan yang benar dan indah |
| 4 | Tilawah Mutqin | Waqaf-ibtida', kelancaran juz pilihan | Persiapan tahfidz |

Durasi setiap level dapat dikonfigurasi (default: 8–12 minggu).

### 5.2 Talaqqi Loop

```text
Belajar materi mandiri
        ↓
Sesi live: pengajar mencontohkan, peserta membaca bergiliran
        ↓
Setoran: peserta merekam bacaan tugas
        ↓
Koreksi: pengajar memberi skor rubrik, komentar bertanda waktu, contoh audio
        ↓
Perbaikan: peserta merekam ulang bila "Perlu Ulang"
        ↓
Ujian level → Syahadah → Naik level
```

Setoran rekaman adalah fitur kunci dua format sekaligus:
- untuk **kelas kelompok**, setoran menutup kelemahan waktu live yang terbagi;
- untuk peserta yang **malu**, setoran memungkinkan dikoreksi tanpa membaca di depan orang lain.

### 5.3 Kelas Kelompok (5–10 peserta)

**Aturan kapasitas:**

| Parameter | Default | Configurable |
|---|---|---|
| Minimum untuk membuka kelas | 5 | Ya |
| Kapasitas maksimum | 10 (direkomendasikan 8) | Ya, batas keras 10 |
| Batas waktu pemenuhan kuota | H-3 sebelum sesi pertama | Ya |
| Sesi per minggu | 2 | Ya |
| Durasi sesi | 90 menit (10 peserta) / 60–75 menit (≤6 peserta) | Ya |

**Alasan batas 10:** dalam talaqqi, setiap peserta perlu waktu membaca dan dikoreksi. Dengan 10 peserta × ±6 menit, giliran baca saja sudah memakan 60 menit. Di atas itu, kualitas koreksi turun.

**Template sesi 90 menit:**

| Menit | Kegiatan |
|---|---|
| 0–10 | Pembukaan, murajaah singkat |
| 10–25 | Materi baru, pengajar mencontohkan |
| 25–85 | Giliran baca dan koreksi (±6 menit per peserta) |
| 85–90 | Penutup, penjelasan tugas setoran |

**Siklus hidup kelas:**

```text
DRAFT → OPEN (pendaftaran) → CONFIRMED (kuota min. terpenuhi) → RUNNING → COMPLETED
                        └→ NOT_MET (kuota tidak terpenuhi) → digabung / dijadwal ulang / refund
CANCELLED (oleh admin, dengan alasan tercatat)
```

**Fitur kelas:**
- daftar tunggu (waitlist) saat kelas penuh;
- pindah kelas (dengan persetujuan admin, kapasitas dicek);
- penggantian pengajar sementara (substitute) dengan jejak audit;
- komposisi kelas terpisah antara **remaja dan dewasa** (tidak dicampur), dan mengikuti aturan pengajar §5.5.

### 5.4 Privat (1-on-1)

**Model pembelian:** paket kredit sesi (mis. 4, 8, 12 sesi), masa berlaku dapat dikonfigurasi.

**Booking:**
- pengajar mengisi ketersediaan (slot berulang mingguan + pengecualian/cuti);
- peserta memilih pengajar yang memenuhi aturan §5.5, lalu memilih slot;
- opsi "jadwal tetap": booking berulang otomatis setiap minggu selama kredit tersedia.

**Kebijakan reschedule & pembatalan (default, configurable):**

| Kejadian | Akibat |
|---|---|
| Peserta membatalkan ≥12 jam sebelum sesi | Kredit kembali |
| Peserta membatalkan <12 jam / tidak hadir | Kredit hangus (pengajar tetap dibayar sesuai kebijakan) |
| Pengajar membatalkan / tidak hadir | Kredit kembali + kompensasi sesuai kebijakan, tercatat untuk evaluasi pengajar |
| Gangguan teknis terverifikasi | Diputuskan admin, tercatat |

### 5.5 Aturan Penugasan Pengajar

- **Default:** pengajar dan peserta sesama jenis untuk **privat** dan untuk **semua kelas remaja**. Aturan ini dapat dikonfigurasi per program oleh admin dengan persetujuan Dewan Pembina.
- Kelas dewasa kelompok mengikuti kebijakan lembaga yang sama kecuali ditetapkan lain.
- Untuk menjalankan aturan ini, platform mengumpulkan **preferensi kelompok belajar (ikhwan/akhwat)**. Ini **pengecualian yang disengaja** dari prinsip data minimization v1: data dikumpulkan dengan tujuan tunggal (penugasan pengajar dan kelas), dijelaskan dalam Privacy Notice, dan tidak dipakai untuk tujuan lain.

### 5.6 Tes Penempatan

- Bagian 1 (wajib): rekaman membaca 3–5 potongan bacaan bertingkat, dinilai pengajar atau musyrif dengan rubrik.
- Bagian 2 (opsional): kuis singkat pengenalan huruf dan tajwid dasar.
- Hasil: rekomendasi level + catatan singkat. SLA penilaian: 48 jam.
- Peserta dapat memilih level satu tingkat di bawah rekomendasi, tidak di atasnya, kecuali disetujui musyrif.

### 5.7 Rubrik Penilaian

Skala 1–4 per kompetensi. Deskriptor detail disusun dan dikalibrasi oleh musyrif dan Dewan Pembina.

| Kompetensi | 1 — Belum | 2 — Berkembang | 3 — Cakap | 4 — Mahir |
|---|---|---|---|---|
| Pengenalan huruf & harakat | | | | |
| Makharijul huruf | | | | |
| Sifatul huruf | | | | |
| Hukum tajwid | | | | |
| Mad (panjang-pendek) | | | | |
| Kelancaran | | | | |
| Waqaf & ibtida' | | | | |

Setiap level memilih kompetensi yang relevan dan skor minimal kelulusan (default: semua kompetensi wajib ≥3).

---

## 6. User Journeys

### 6.1 Dewasa — Kelas Kelompok

```text
Landing → Katalog → Daftar (email/Google) → Privacy acknowledgement
→ Tes penempatan → Rekomendasi level → Pilih jadwal kelas → Bayar
→ Konfirmasi kelas (kuota terpenuhi) → Orientasi
→ Siklus mingguan: materi mandiri → sesi live → setoran → koreksi
→ Ujian level → Syahadah → Tawaran level berikutnya
```

### 6.2 Dewasa — Privat

```text
Daftar → Tes penempatan → Pilih pengajar → Beli paket kredit
→ Booking slot (atau jadwal tetap) → Sesi privat → Setoran → Koreksi
→ Ujian level → Syahadah → Isi ulang kredit
```

### 6.3 Remaja (dengan Wali)

```text
Wali mendaftar akun wali → Membuat profil remaja (nama, tahun lahir)
→ Persetujuan wali (versi tercatat) → Undangan login untuk remaja
→ Remaja mengerjakan tes penempatan → Wali melihat rekomendasi
→ Wali memilih format & membayar → Remaja belajar
→ Wali menerima ringkasan mingguan (kehadiran, progres, catatan pengajar)
```

Alternatif: remaja memulai pendaftaran sendiri → sistem **menahan akun** dalam status `PENDING_GUARDIAN` sampai wali menyetujui lewat tautan email/WhatsApp. Selama status itu, remaja tidak dapat bertransaksi, bergabung ke kelas, atau mengunggah rekaman.

### 6.4 Pengajar

```text
Login → Dashboard hari ini (sesi, setoran menunggu, booking baru)
→ Mulai sesi → Isi presensi → Catatan sesi
→ Antrian setoran → Dengarkan → Skor rubrik + komentar + audio contoh → Kembalikan
→ Laporan honor bulanan
```

### 6.5 Musyrif

```text
Login → Dashboard mutu (SLA koreksi, sampel acak, eskalasi)
→ Review sampel koreksi → Beri umpan balik ke pengajar
→ Sesi kalibrasi rubrik → Setujui hasil ujian level
```

---

## 7. Functional Requirements

Prioritas: **P0** = wajib saat peluncuran (R1) · **P1** = R2 · **P2** = R3/Scale.

### 7.1 Situs Publik & Katalog

| ID | Requirement | Prio |
|---|---|---|
| FR-PUB-01 | Landing page dengan proposisi nilai, cara kerja, profil pengajar (nama, bio singkat, sertifikasi), FAQ, testimoni nyata (dengan izin) | P0 |
| FR-PUB-02 | Katalog program per level: format (kelompok/privat), durasi, jadwal tersedia, harga, sisa kursi | P0 |
| FR-PUB-03 | Filter: format, level, jadwal (pagi/siang/malam/akhir pekan), kelompok belajar (ikhwan/akhwat), remaja/dewasa | P0 |
| FR-PUB-04 | Halaman detail kelas tidak menampilkan link Zoom atau data peserta lain | P0 |
| FR-PUB-05 | Privacy Notice, Syarat & Ketentuan, Kebijakan Pembatalan & Refund, Kode Etik & Safeguarding, Kontak | P0 |
| FR-PUB-06 | Tombol "Konsultasi via WhatsApp" ke admin (bukan ke pengajar) | P0 |

### 7.2 Akun, Identitas & Onboarding

| ID | Requirement | Prio |
|---|---|---|
| FR-ACC-01 | Daftar & login: email/password (dengan verifikasi) dan Google Sign-In | P0 |
| FR-ACC-02 | **Age gate**: input tahun & bulan lahir saat daftar. <13 ditolak dengan pesan ramah; 13–17 masuk alur wali; 18+ alur dewasa | P0 |
| FR-ACC-03 | Akun wali: dapat mengelola satu atau lebih profil remaja | P0 |
| FR-ACC-04 | Persetujuan wali: tercatat dengan versi dokumen, waktu, metode, dan identitas akun wali | P0 |
| FR-ACC-05 | Status akun remaja `PENDING_GUARDIAN` → `ACTIVE` hanya setelah persetujuan wali | P0 |
| FR-ACC-06 | Saat remaja berulang tahun ke-18: notifikasi transisi; akun beralih ke akun dewasa mandiri, akses wali dicabut kecuali peserta memilih mempertahankan | P1 |
| FR-ACC-07 | Profil minimal: nama, email, WhatsApp (opsional untuk dewasa, wajib untuk wali), kelompok belajar, zona waktu | P0 |
| FR-ACC-08 | Reset password, manajemen sesi login, logout semua perangkat | P0 |
| FR-ACC-09 | MFA untuk staf (admin, finance, musyrif, privacy admin) | P0 |
| FR-ACC-10 | MFA opsional untuk peserta & wali | P2 |

### 7.3 Tes Penempatan

| ID | Requirement | Prio |
|---|---|---|
| FR-PLC-01 | Alur tes: instruksi, cek mikrofon, rekam bacaan bertingkat, kuis opsional | P0 |
| FR-PLC-02 | Antrian penilaian untuk pengajar/musyrif dengan SLA 48 jam dan pengingat | P0 |
| FR-PLC-03 | Hasil: level rekomendasi, skor rubrik, catatan; dikirim via email/WhatsApp | P0 |
| FR-PLC-04 | Peserta dapat mengulang tes setelah jeda yang dapat dikonfigurasi | P1 |

### 7.4 Program, Level, Kelas & Enrollment

| ID | Requirement | Prio |
|---|---|---|
| FR-CLS-01 | CRUD program, level, modul, lesson dengan status: Draft → In Review → Approved → Published → Archived | P0 |
| FR-CLS-02 | Membuat kelas kelompok: level, pengajar, jadwal berulang, kapasitas, kuota minimum, segmen (remaja/dewasa), kelompok belajar | P0 |
| FR-CLS-03 | Aturan siklus hidup kelas (§5.3) termasuk status NOT_MET dan tindakannya | P0 |
| FR-CLS-04 | Waitlist dengan penawaran kursi otomatis berbatas waktu | P1 |
| FR-CLS-05 | Pindah kelas & penggantian pengajar dengan jejak audit | P0 |
| FR-CLS-06 | Enrollment otomatis setelah pembayaran sukses; enrollment manual oleh admin (beasiswa, kompensasi) dengan alasan tercatat | P0 |
| FR-CLS-07 | Kalender kelas: sesi dibuat otomatis dari jadwal berulang; libur nasional dan pengecualian dapat diatur | P0 |
| FR-CLS-08 | Versi kurikulum: kelas yang sedang berjalan tetap memakai versi saat kelas dibuka | P1 |

### 7.5 Penjadwalan & Booking Privat

| ID | Requirement | Prio |
|---|---|---|
| FR-BKG-01 | Ketersediaan pengajar: slot berulang, pengecualian, cuti, batas sesi per hari | P0 |
| FR-BKG-02 | Booking oleh peserta (atau wali untuk remaja) dengan aturan penugasan §5.5 | P0 |
| FR-BKG-03 | Jadwal tetap mingguan (recurring booking) | P0 |
| FR-BKG-04 | Reschedule & pembatalan sesuai kebijakan §5.4; mutasi kredit tercatat | P0 |
| FR-BKG-05 | Pencegahan double-booking pengajar lintas kelas kelompok dan privat | P0 |
| FR-BKG-06 | Semua jadwal disimpan dalam UTC, ditampilkan sesuai zona waktu pengguna (WIB/WITA/WIT/luar negeri) | P0 |
| FR-BKG-07 | Sinkronisasi kalender (file .ics / Google Calendar) | P1 |

### 7.6 Sesi Live

| ID | Requirement | Prio |
|---|---|---|
| FR-LIVE-01 | Provider: Zoom (default) dengan lapisan abstraksi agar dapat diganti (Google Meet dll.) | P0 |
| FR-LIVE-02 | Fase awal: link meeting dimasukkan admin/pengajar. Fase lanjut: dibuat otomatis via Zoom API | P0 / P1 |
| FR-LIVE-03 | Tombol "Masuk Kelas" hanya muncul untuk peserta terdaftar dan staf berwenang, aktif 15 menit sebelum sesi; link tidak ditampilkan mentah | P0 |
| FR-LIVE-04 | Akses link tercatat di audit log (`LIVE_LINK_ACCESSED`) | P0 |
| FR-LIVE-05 | **Presensi ditandai pengajar** per peserta: Hadir / Terlambat / Izin / Tidak Hadir | P0 |
| FR-LIVE-06 | Presensi otomatis dari laporan partisipan Zoom sebagai pembanding | P1 |
| FR-LIVE-07 | Catatan sesi oleh pengajar: materi yang dibahas, tugas setoran | P0 |
| FR-LIVE-08 | Kebijakan rekaman sesi per program (lihat §11 dan §21). Rekaman, jika ada, disimpan privat dengan akses terbatas | P1 |
| FR-LIVE-09 | Pengaturan Zoom wajib: waiting room aktif, peserta tidak bisa berbagi layar, chat privat antar peserta nonaktif untuk kelas remaja | P0 |

### 7.7 Learning Room (Belajar Mandiri)

| ID | Requirement | Prio |
|---|---|---|
| FR-LRN-01 | Halaman "Lanjutkan Belajar": lesson berikutnya, sesi berikutnya, setoran yang menunggu | P0 |
| FR-LRN-02 | Pemutar video (streaming adaptif, kecepatan putar, subtitle) | P0 |
| FR-LRN-03 | Pemutar audio dengan pengulangan per segmen (A-B repeat) untuk latihan meniru | P0 |
| FR-LRN-04 | Viewer PDF & dokumen; unduhan hanya untuk materi yang diizinkan | P0 |
| FR-LRN-05 | **Viewer teks Al-Qur'an**: Rasm Utsmani sesuai Mushaf Standar Indonesia, RTL, ukuran huruf dapat diatur, sorot per ayat, audio murattal per ayat (lisensi wajib dicek) | P0 |
| FR-LRN-06 | Mode tajwid berwarna | P1 |
| FR-LRN-07 | Lesson mikro 5–10 menit sebagai standar desain konten | P0 |
| FR-LRN-08 | Penanda lesson selesai: otomatis untuk video (≥90% ditonton) dan kuis (dikerjakan); manual untuk materi baca | P0 |
| FR-LRN-09 | Mode hemat data (kualitas video rendah default di jaringan seluler) | P1 |
| FR-LRN-10 | Akses offline terbatas untuk audio & PDF (PWA) | P2 |

### 7.8 Setoran & Koreksi (Fitur Inti)

| ID | Requirement | Prio |
|---|---|---|
| FR-STR-01 | Perekam suara di browser: cek mikrofon, rekam, putar ulang, rekam ulang sebelum kirim | P0 |
| FR-STR-02 | Durasi maksimum per setoran dapat dikonfigurasi (default 5 menit) | P0 |
| FR-STR-03 | Upload yang tahan putus (resumable, retry otomatis) — kondisi sinyal seluler tidak stabil | P0 |
| FR-STR-04 | Format: Opus/WebM, dengan fallback AAC/MP4 untuk Safari iOS; normalisasi di server | P0 |
| FR-STR-05 | Status setoran: Draft → Dikirim → Dinilai → **Perlu Ulang** / **Diterima** | P0 |
| FR-STR-06 | Antrian koreksi pengajar: urut menurut tenggat, filter per kelas/peserta | P0 |
| FR-STR-07 | Koreksi: skor rubrik per kompetensi, **komentar bertanda waktu** pada waveform, **balasan audio** (contoh bacaan benar), status akhir | P0 |
| FR-STR-08 | SLA koreksi default 48 jam; pengingat ke pengajar; eskalasi ke musyrif bila terlewat | P0 |
| FR-STR-09 | Riwayat setoran per peserta: bandingkan rekaman awal dan terbaru ("dengar kemajuanmu") | P0 |
| FR-STR-10 | Setoran bebas (di luar tugas) dengan batas per minggu | P1 |
| FR-STR-11 | Rekaman setoran hanya dapat diakses peserta, pengajarnya, musyrif, dan wali (jika diizinkan) | P0 |

### 7.9 Penilaian & Gradebook

| ID | Requirement | Prio |
|---|---|---|
| FR-ASM-01 | Kuis teori tajwid: pilihan ganda, benar/salah, mencocokkan, pilih hukum tajwid pada potongan ayat | P0 |
| FR-ASM-02 | Bank soal per level dengan acak urutan soal & opsi | P1 |
| FR-ASM-03 | Rubrik per level dapat dikonfigurasi (§5.7) | P0 |
| FR-ASM-04 | **Ujian level (munaqasyah)**: setoran ujian + sesi ujian live opsional; dinilai pengajar, disetujui musyrif | P0 |
| FR-ASM-05 | Gradebook pengajar: matriks peserta × kompetensi, tren skor | P0 |
| FR-ASM-06 | Remedial: bila gagal ujian, peserta mendapat rencana perbaikan dan jadwal ujian ulang | P0 |
| FR-ASM-07 | Kalibrasi antar penilai: musyrif menilai ulang sampel; selisih skor dilaporkan | P1 |

### 7.10 Progress & Kompetensi

Lihat spesifikasi lengkap di §8.

| ID | Requirement | Prio |
|---|---|---|
| FR-PRG-01 | Hitung dan tampilkan Keterlibatan dan Penguasaan sebagai dua angka terpisah | P0 |
| FR-PRG-02 | Dashboard peserta menjawab: saya di level berapa, apa berikutnya, kapan sesi berikutnya, kompetensi mana yang perlu diperbaiki | P0 |
| FR-PRG-03 | Status kelulusan level otomatis berdasarkan aturan §8.3 | P0 |
| FR-PRG-04 | Peringatan risiko putus belajar ke pengajar/admin (mis. absen 2 sesi berturut-turut, tidak setor 7 hari) — hanya dari data aktivitas belajar, tanpa profiling perilaku | P1 |

### 7.11 Sertifikat (Syahadah)

| ID | Requirement | Prio |
|---|---|---|
| FR-CRT-01 | Syahadah per level: nama, level, tanggal, pengajar, musyrif penyetuju, nomor unik | P0 |
| FR-CRT-02 | Halaman verifikasi publik via nomor/QR yang **hanya** menampilkan validitas, nama, level, tanggal | P1 |
| FR-CRT-03 | Pencabutan sertifikat dengan alasan tercatat | P1 |

### 7.12 Komunikasi & Notifikasi

| ID | Requirement | Prio |
|---|---|---|
| FR-COM-01 | Pengumuman kelas dari pengajar/admin | P0 |
| FR-COM-02 | Pesan dalam platform peserta ↔ pengajar, **terekam dan dapat diaudit**. Untuk remaja: wali menerima salinan atau ringkasan (keputusan §21) | P0 |
| FR-COM-03 | **Larangan kontak di luar platform** antara pengajar dan peserta remaja (kebijakan + kode etik); grup WhatsApp kelas remaja, jika ada, dikelola admin dengan wali sebagai anggota | P0 |
| FR-COM-04 | Notifikasi email: verifikasi, pembayaran, konfirmasi kelas, pengingat sesi, hasil koreksi, ujian | P0 |
| FR-COM-05 | Notifikasi WhatsApp (via penyedia resmi WhatsApp Business API): pengingat sesi H-1 dan 1 jam, setoran dikembalikan | P0 |
| FR-COM-06 | Preferensi notifikasi per pengguna; pesan promosi hanya dengan persetujuan terpisah | P0 |
| FR-COM-07 | Diskusi kelas termoderasi (bukan forum publik) | P2 |

### 7.13 Portal Wali

| ID | Requirement | Prio |
|---|---|---|
| FR-GRD-01 | Kelola profil remaja, persetujuan, dan pencabutan persetujuan | P0 |
| FR-GRD-02 | Lihat jadwal, kehadiran, status setoran, skor ringkas, catatan pengajar | P0 |
| FR-GRD-03 | Pembayaran & riwayat transaksi untuk remaja | P0 |
| FR-GRD-04 | Ringkasan mingguan via email/WhatsApp | P1 |
| FR-GRD-05 | Saluran laporan kekhawatiran (safeguarding) langsung ke lembaga | P0 |

### 7.14 Workspace Pengajar

| ID | Requirement | Prio |
|---|---|---|
| FR-TCH-01 | Dashboard hari ini: sesi, setoran menunggu, booking baru, ujian yang harus dinilai | P0 |
| FR-TCH-02 | Kelola ketersediaan & cuti | P0 |
| FR-TCH-03 | Daftar peserta per kelas dengan progres dan catatan | P0 |
| FR-TCH-04 | Catatan pengajar per peserta (privat, mengikuti kebijakan akses & retensi) | P0 |
| FR-TCH-05 | Laporan honor bulanan & rincian aktivitas | P0 |
| FR-TCH-06 | Pengajar dapat mengusulkan materi; publikasi hanya setelah review | P1 |
| FR-TCH-07 | Profil pengajar: bio, sertifikasi, sanad/metode (diverifikasi admin sebelum tampil) | P0 |

### 7.15 Supervisi Mutu (Musyrif)

| ID | Requirement | Prio |
|---|---|---|
| FR-QA-01 | Dashboard mutu: SLA koreksi per pengajar, kehadiran pengajar, skor kepuasan peserta | P0 |
| FR-QA-02 | Sampel acak koreksi untuk direview (mis. 5% per pengajar per bulan) | P1 |
| FR-QA-03 | Umpan balik ke pengajar dan rencana pengembangan | P1 |
| FR-QA-04 | Persetujuan hasil ujian level | P0 |
| FR-QA-05 | Survei kepuasan singkat setelah sesi ke-4 dan akhir level | P1 |

### 7.16 Pengelolaan Pengajar (Teacher Academy)

| ID | Requirement | Prio |
|---|---|---|
| FR-TA-01 | Pipeline rekrutmen: aplikasi → tes bacaan → micro-teaching → wawancara → keputusan | P1 |
| FR-TA-02 | Status pengajar: Kandidat → Dalam Pelatihan → Aktif → Cuti → Nonaktif | P0 |
| FR-TA-03 | Modul pelatihan internal (pedagogi, rubrik, safeguarding, tools) dengan kelulusan wajib sebelum aktif | P1 |
| FR-TA-04 | Kontrak, kode etik, dan pernyataan safeguarding yang ditandatangani dan berversi | P0 |
| FR-TA-05 | Kepemilikan konten & materi yang dibuat untuk lembaga diatur dalam perjanjian | P0 |

### 7.17 Commerce: Produk, Pembayaran & Refund

| ID | Requirement | Prio |
|---|---|---|
| FR-PAY-01 | Katalog produk: (a) kelas kelompok per level atau per bulan, (b) paket kredit privat, (c) biaya tes penempatan (opsional, dapat Rp0) | P0 |
| FR-PAY-02 | Checkout via payment gateway berizin: QRIS, Virtual Account, e-wallet; kartu kredit opsional | P0 |
| FR-PAY-03 | Status transaksi via webhook dengan verifikasi signature; idempoten | P0 |
| FR-PAY-04 | Invoice/bukti bayar otomatis | P0 |
| FR-PAY-05 | **Transaksi peserta remaja hanya oleh atau dengan persetujuan wali** | P0 |
| FR-PAY-06 | Kursi kelas ditahan sementara (mis. 30 menit) selama pembayaran pending | P0 |
| FR-PAY-07 | Refund: pengajuan, persetujuan finance (maker-checker), eksekusi, jejak audit; kebijakan refund dipublikasikan | P0 |
| FR-PAY-08 | Kode promo & diskon (persentase/nominal, kuota, masa berlaku) | P1 |
| FR-PAY-09 | Beasiswa: enrollment gratis/diskon yang diberikan admin dengan alasan tercatat; **dana beasiswa dikelola di luar platform** | P1 |
| FR-PAY-10 | Cicilan / auto-renew bulanan | P2 |
| FR-PAY-11 | Rekonsiliasi harian dengan laporan payment gateway | P1 |

### 7.18 Honor Pengajar

| ID | Requirement | Prio |
|---|---|---|
| FR-HON-01 | Skema honor configurable per pengajar/level: per sesi kelompok, per sesi privat, per setoran dinilai, per ujian | P0 |
| FR-HON-02 | Perhitungan otomatis dari data presensi, sesi selesai, dan koreksi yang tercatat | P0 |
| FR-HON-03 | Laporan bulanan: draft → review pengajar → persetujuan finance → dibayar | P0 |
| FR-HON-04 | Penyesuaian manual (bonus/potongan) dengan alasan dan persetujuan berlapis | P0 |
| FR-HON-05 | Ekspor untuk transfer massal; integrasi disbursement otomatis | P0 / P2 |

### 7.19 Admin & Operasional

| ID | Requirement | Prio |
|---|---|---|
| FR-ADM-01 | Manajemen pengguna: cari, filter, nonaktifkan, reset akses, lihat enrollment & transaksi | P0 |
| FR-ADM-02 | Manajemen kelas, jadwal, pengajar, substitusi | P0 |
| FR-ADM-03 | Tiket layanan pelanggan sederhana (kategori, status, penanggung jawab) | P1 |
| FR-ADM-04 | Impor peserta massal (CSV) untuk cohort pilot | P1 |
| FR-ADM-05 | Konfigurasi kebijakan: kapasitas, SLA, pembatalan, retensi, aturan penugasan | P0 |

### 7.20 Laporan & Analitik

| ID | Requirement | Prio |
|---|---|---|
| FR-RPT-01 | Funnel: kunjungan → daftar → tes penempatan → bayar → sesi pertama | P0 |
| FR-RPT-02 | Operasional: fill rate kelas, kelas NOT_MET, utilisasi pengajar, SLA koreksi | P0 |
| FR-RPT-03 | Belajar: retensi minggu ke-4, kelulusan level, kenaikan skor rubrik, drop-off per modul | P0 |
| FR-RPT-04 | Keuangan: pendapatan per produk, refund, honor, margin kontribusi per kelas | P1 |
| FR-RPT-05 | Analitik agregat; data individual hanya untuk peran yang berwenang. **Tanpa profiling perilaku untuk pengguna di bawah 18** | P0 |

---

## 8. Progress & Competency Engine

### 8.1 Prinsip

Progress v1 menghitung item yang ditandai selesai. Itu mengukur kepatuhan, bukan kemampuan. v2 memisahkan dua hal yang berbeda dan **tidak pernah menggabungkannya menjadi satu angka rata-rata**.

### 8.2 Dua Sumbu

**A. Keterlibatan (Engagement) — "seberapa rajin saya belajar"**

```text
Keterlibatan Level =
  (Kehadiran sesi wajib × 40%)
+ (Setoran wajib yang dikirim × 40%)
+ (Lesson mandiri wajib yang selesai × 20%)
```

Bobot configurable per program. Untuk privat, "sesi wajib" = sesi yang sudah dibooking dan tidak dibatalkan sesuai kebijakan.

**B. Penguasaan (Mastery) — "seberapa baik bacaan saya"**

```text
Skor Kompetensi_k = skor rubrik terbaru untuk kompetensi k (skala 1–4),
                    dari setoran berstatus Diterima atau ujian

Penguasaan Level = jumlah kompetensi wajib dengan skor ≥ ambang
                   / total kompetensi wajib × 100
```

Tampilan peserta: radar/bar per kompetensi + tren antar setoran, bukan hanya persentase.

### 8.3 Kelulusan Level (default, configurable)

```text
LULUS LEVEL jika:
  Kehadiran sesi wajib       ≥ 75%
  Setoran wajib dikirim      ≥ 80%
  Ujian level                semua kompetensi wajib ≥ 3
  Disetujui musyrif
```

### 8.4 Event yang Dicatat

```text
PLACEMENT_SUBMITTED, PLACEMENT_SCORED
LESSON_STARTED, LESSON_COMPLETED, QUIZ_SUBMITTED
SESSION_SCHEDULED, SESSION_ATTENDANCE_MARKED, SESSION_COMPLETED
RECITATION_SUBMITTED, RECITATION_REVIEWED, RECITATION_RETURNED, RECITATION_ACCEPTED
LEVEL_EXAM_SUBMITTED, LEVEL_EXAM_SCORED, LEVEL_EXAM_APPROVED
LEVEL_COMPLETED, CERTIFICATE_ISSUED
```

---

## 9. Model Data

### 9.1 Identitas & Akses

- `users` — id, full_name, email, phone, birth_year_month, account_type (adult/minor/guardian/staff), learning_group (ikhwan/akhwat), timezone, status, created_at, updated_at
- `auth_identities` — user_id, provider, provider_subject, email
- `roles`, `user_roles`
- `guardian_links` — guardian_user_id, minor_user_id, relationship, status, consent_record_id, created_at, revoked_at

### 9.2 Kurikulum & Konten

- `programs`, `levels`, `modules`, `lessons`, `content_assets`
- `content_versions` — entity, version, status, reviewer_id, approved_at
- `quran_sources` — sumber teks, versi, status tashih/lisensi
- `rubrics`, `rubric_competencies`, `level_requirements`

### 9.3 Kelas, Jadwal & Booking

- `classes` — level_id, format (group/private), segment (minor/adult), learning_group, teacher_id, capacity, min_quota, status, curriculum_version
- `class_members` — class_id, user_id, status, joined_at, left_at
- `waitlist_entries`
- `sessions` — class_id, start_at (UTC), end_at, provider, meeting_ref, status, substitute_teacher_id
- `attendance` — session_id, user_id, status, marked_by, marked_at
- `teacher_availability`, `teacher_time_off`
- `bookings` — learner_id, teacher_id, session_id, credit_ledger_id, status, cancelled_by, cancel_reason

### 9.4 Belajar & Penilaian

- `lesson_progress`
- `placement_tests`, `placement_results`
- `assignments` (tugas setoran)
- `recitation_submissions` — assignment_id, user_id, audio_asset_id, duration, status, submitted_at
- `recitation_reviews` — submission_id, reviewer_id, status, reviewed_at
- `review_annotations` — review_id, timestamp_ms, comment, audio_asset_id
- `rubric_scores` — subject (submission/exam/placement), competency_id, score, scorer_id
- `quizzes`, `quiz_questions`, `quiz_attempts`
- `level_exams`, `level_results`
- `certificates`
- `teacher_notes`

### 9.5 Commerce & Honor

- `products`, `prices`
- `orders`, `order_items`, `payments` (gateway_ref, method, status, raw_webhook_ref)
- `credit_ledger` — user_id, product_id, delta, reason, balance_after, expires_at
- `refunds` — order_id, amount, reason, requested_by, approved_by, status
- `promo_codes`, `scholarship_grants`
- `honor_schemes`, `honor_statements`, `honor_lines`, `honor_adjustments`

### 9.6 Komunikasi, Mutu & Safeguarding

- `announcements`, `messages`, `notification_preferences`, `notifications`
- `qa_reviews`, `satisfaction_surveys`
- `safeguarding_reports` — reporter, subject, category, status, handled_by (akses sangat terbatas)
- `teacher_profiles`, `teacher_certifications`, `teacher_agreements`

### 9.7 Privasi & Audit

- `privacy_notice_versions`, `consent_records` (termasuk `guardian_consent`), `data_requests`, `retention_policies`, `audit_events`

---

## 10. Peran & Hak Akses

Prinsip: **least privilege**, ditegakkan di server.

| Data / Aksi | Peserta | Wali | Pengajar | Musyrif | Admin Ops | Finance | Privacy Admin |
|---|---|---|---|---|---|---|---|
| Profil diri | Baca/ubah | Profil remaja yang ditautkan | Peserta di kelasnya: nama & kelompok | Peserta yang disupervisi | Ya | Nama & transaksi | Ya (untuk permintaan subjek data) |
| Setoran & koreksi | Miliknya | Sesuai kebijakan §21 | Peserta di kelasnya | Peserta pengajar yang disupervisi | Tidak (default) | Tidak | Atas permintaan formal |
| Skor & progres | Miliknya | Ringkasan remaja | Peserta di kelasnya | Ya | Agregat + individu bila perlu operasional | Tidak | Atas permintaan formal |
| Catatan pengajar | Tidak (default) | Ringkasan yang dibagikan | Miliknya | Ya | Tidak | Tidak | Atas permintaan formal |
| Link sesi live | Sesi miliknya | Tidak | Sesinya | Ya | Ya | Tidak | Tidak |
| Transaksi | Miliknya | Transaksi remaja | Tidak | Tidak | Baca | Ya | Atas permintaan formal |
| Honor | Tidak | Tidak | Miliknya | Tidak | Tidak | Ya | Tidak |
| Laporan safeguarding | Buat | Buat | Buat | Lihat yang ditugaskan | Lihat yang ditugaskan | Tidak | Ya |
| Audit log | Tidak | Tidak | Tidak | Tidak | Tidak | Tidak | Ya (baca saja) |

Tidak ada peran, termasuk Super Admin, yang dapat mengubah atau menghapus audit log melalui aplikasi.

---

## 11. Perlindungan Anak & Safeguarding

Masuknya segmen remaja mengubah profil risiko platform secara mendasar. Bagian ini wajib (P0).

### 11.1 Dasar

- UU PDP mengategorikan data anak sebagai data pribadi yang bersifat spesifik, dan Pasal 25 mewajibkan pemrosesan data pribadi anak mendapat persetujuan orang tua dan/atau wali.
- PP No. 17 Tahun 2025 (PP Tunas) beserta Permenkomdigi No. 9 Tahun 2026 sebagai aturan pelaksananya mewajibkan PSE menetapkan batas usia minimum, verifikasi usia, persetujuan orang tua, privasi tinggi, dan larangan profiling anak. Usia 13 sampai sebelum 16 tahun hanya boleh pada layanan berprofil risiko rendah dengan persetujuan orang tua; 16 sampai sebelum 18 tahun dengan persetujuan orang tua.
- Transaksi oleh pengguna anak memerlukan mekanisme persetujuan orang tua.

> Ringkasan ini adalah persyaratan produk, bukan nasihat hukum. Klasifikasi risiko platform, metode verifikasi usia yang memadai, dan bentuk persetujuan wali harus dikonfirmasi dengan konsultan hukum terhadap teks PP Tunas dan Permenkomdigi 9/2026.

### 11.2 Desain Berisiko Rendah (untuk akun di bawah 18)

- Tidak ada profil publik, pencarian pengguna, atau daftar peserta yang terlihat oleh peserta lain di luar nama depan di kelasnya.
- Tidak ada pesan langsung antar peserta.
- Pesan pengajar ↔ remaja hanya di dalam platform, terekam, dan dapat diaudit.
- Tidak ada iklan, rekomendasi berbasis profiling, atau leaderboard publik.
- Pengaturan privasi paling ketat sebagai default.

### 11.3 Kontrol Operasional

- Pengajar kelas remaja dan privat remaja: sesama jenis (default), lulus pelatihan safeguarding, menandatangani kode etik.
- Larangan meminta atau menyimpan nomor pribadi, akun media sosial, atau foto peserta remaja.
- Sesi privat remaja: link hanya dari platform; wali boleh ikut mengamati.
- Rekaman sesi privat remaja: **direkomendasikan aktif** sebagai perlindungan bagi peserta dan pengajar, dengan persetujuan wali, retensi singkat (mis. 30 hari), dan akses hanya untuk penanganan insiden. Keputusan final di §21.
- Saluran pelaporan safeguarding bagi peserta, wali, dan pengajar; SOP penanganan dengan penanggung jawab dan tenggat.
- Penonaktifan sementara pengajar saat investigasi.

### 11.4 Verifikasi Usia & Persetujuan Wali (P0)

- Age gate saat pendaftaran.
- Persetujuan wali melalui akun wali terverifikasi (email + nomor WhatsApp terverifikasi OTP).
- Metode verifikasi tambahan mengikuti ketentuan pelaksana yang berlaku. **Jangan mengumpulkan NIK atau biometrik kecuali secara tegas diwajibkan**, dan bila diwajibkan, gunakan penyedia verifikasi pihak ketiga tanpa menyimpan data mentah di platform.

---

## 12. Privasi, Persetujuan & Audit

Prinsip v1 tetap berlaku (data minimization, privacy by design, auditability). v2 meringkasnya ke kontrol yang wajib:

### 12.1 Data yang Dikumpulkan

| Data | Tujuan | Catatan |
|---|---|---|
| Nama, email | Akun, komunikasi layanan | Wajib |
| WhatsApp | Pengingat sesi; wajib untuk wali | Opsional untuk dewasa |
| Tahun & bulan lahir | Age gate & kepatuhan perlindungan anak | Bukan tanggal lahir lengkap |
| Kelompok belajar (ikhwan/akhwat) | Penugasan pengajar & kelas | Satu tujuan, dijelaskan di Privacy Notice |
| Rekaman suara setoran | Koreksi & penilaian | Retensi terbatas |
| Skor & catatan | Layanan pendidikan | Akses terbatas |
| Data transaksi | Pembayaran & kewajiban akuntansi | Data kartu tidak disimpan platform |

Tetap **tidak** dikumpulkan: NIK/KTP (kecuali diwajibkan, lihat §11.4), alamat lengkap, foto, lokasi presisi, data kesehatan.

### 12.2 Kontrol Wajib (P0)

- Privacy Notice berversi; persetujuan dan acknowledgement berversi (termasuk persetujuan wali).
- Persetujuan pemasaran terpisah dari layanan inti, tidak dibundel.
- Audit trail append-only untuk aksi penting: login staf, akses data peserta oleh staf, ekspor data, perubahan peran, akses link sesi, keputusan ujian, refund, perubahan honor, persetujuan & pencabutannya.
- Permintaan subjek data (akses, koreksi, penghapusan, pencabutan persetujuan) melalui formulir di Pusat Privasi; diproses lewat antrian Privacy Admin dengan status dan SLA yang dapat dikonfigurasi.
- Penilaian dampak pelindungan data (DPIA) **wajib disiapkan sebelum peluncuran**, karena platform memproses data anak dalam skala.

### 12.3 Retensi (default usulan, final oleh legal)

| Data | Retensi usulan |
|---|---|
| Rekaman setoran | Sampai level selesai + 90 hari; kecuali dipilih peserta untuk disimpan sebagai portofolio |
| Rekaman setoran remaja | Sampai level selesai + 30 hari |
| Rekaman sesi privat remaja (jika aktif) | 30 hari, kecuali terkait insiden |
| Skor, syahadah, riwayat level | Selama akun aktif + periode pasca-akun yang ditetapkan |
| Transaksi | Sesuai kewajiban hukum akuntansi/perpajakan |
| Audit log | Periode keamanan/kepatuhan yang ditetapkan |

---

## 13. Konten Al-Qur'an & Tata Kelola Konten

### 13.1 Teks Mushaf

- Gunakan teks sesuai **Mushaf Standar Indonesia (MSI)** dari sumber resmi.
- Mushaf Al-Qur'an yang diterbitkan dan diedarkan di Indonesia, termasuk bentuk digital, diatur PMA No. 44 Tahun 2016 dan pentashihan oleh Lajnah Pentashihan Mushaf Al-Qur'an (LPMQ). **Wajib dikonfirmasi ke LPMQ** apakah penayangan teks Al-Qur'an di platform memerlukan tanda tashih atau cukup menggunakan sumber yang sudah ditashih, dan apa syarat lisensinya.
- Audio murattal: hanya dari sumber berlisensi atau rekaman sendiri.
- Semua cuplikan ayat di materi (PDF, slide, video) dirujuk ke sumber yang sama.

### 13.2 Alur Persetujuan Konten

```text
Pengajar/Tim Kurikulum membuat → Review Musyrif → Review Dewan Pembina
→ Approved → Published (berversi)
```

- Setiap materi diberi label jenis: (1) Teks Al-Qur'an, (2) Hadis/kutipan sumber, (3) Penjelasan/ijtihad pengajar, (4) Materi pendidikan umum.
- Perubahan materi yang sudah terbit membuat versi baru; kelas yang berjalan tidak berubah tanpa persetujuan.

---

## 14. Non-Functional Requirements

| Kategori | Requirement |
|---|---|
| Mobile-first | Semua alur peserta & wali dapat diselesaikan dari ponsel layar 360px. Diuji pada Android kelas menengah dan iPhone |
| Bandwidth | Halaman inti ≤1,5 MB pada muatan pertama; audio setoran ~24–32 kbps; video adaptif mulai 240p |
| Performa | LCP ≤2,5 detik di 4G; aksi utama ≤300 ms server time (p95) |
| Ketersediaan | 99,5% bulanan; jendela maintenance di luar jam kelas puncak (18.00–22.00 WIB) |
| Upload | Setoran 5 menit berhasil di jaringan 3G/4G tidak stabil (resumable) |
| Keamanan | TLS; enkripsi at-rest; secrets di secret manager; signed URL berumur pendek untuk semua aset privat; rate limiting & brute-force protection di auth; MFA staf; pemindaian file unggahan |
| Backup | Backup harian terenkripsi; uji restore terjadwal |
| Aksesibilitas | Kontras cukup, navigasi keyboard, label form, ukuran huruf Arab dapat diperbesar |
| Bahasa | Bahasa Indonesia; teks Arab RTL dengan font MSI; campuran Arab–Indonesia tampil benar |
| Observabilitas | Monitoring aplikasi, log keamanan, alert untuk kegagalan pembayaran & upload |
| Zona waktu | Penyimpanan UTC; tampilan sesuai zona pengguna |

---

## 15. Integrasi & Build vs Buy

Prinsip: **bangun sendiri yang membedakan, sewa yang komoditas.**

| Kapabilitas | Keputusan | Catatan |
|---|---|---|
| Talaqqi (setoran, koreksi, rubrik, level) | **Bangun** | Inti pembeda produk |
| Penjadwalan kelas & booking privat | **Bangun** | Aturan penugasan & kebijakan spesifik |
| Portal wali & safeguarding | **Bangun** | Spesifik kepatuhan |
| Honor pengajar | **Bangun** | Bergantung data presensi & koreksi |
| Video conference | Sewa (Zoom; Meet sebagai alternatif) | Lapisan abstraksi provider |
| Hosting & streaming video | Sewa (layanan video streaming terkelola) | Jangan simpan dan transcode sendiri |
| Penyimpanan objek | Sewa (object storage privat) | Signed URL |
| Pembayaran | Sewa (payment gateway berizin Bank Indonesia) | QRIS, VA, e-wallet |
| Email transaksional | Sewa | |
| WhatsApp | Sewa (penyedia resmi WhatsApp Business API) | Template pesan disetujui |
| Autentikasi | Managed auth / OAuth-OIDC | |
| Teks Al-Qur'an | Sumber resmi MSI | Lihat §13.1 |

**Arah teknis** (tidak mengikat): Next.js/React (PWA) · Node.js API · PostgreSQL · managed auth · object storage privat · job queue untuk notifikasi, retensi, dan honor.

**Catatan alternatif:** LMS open-source (mis. Moodle) dapat menutup fitur LMS umum lebih cepat, tetapi fitur inti talaqqi, booking privat, portal wali, dan honor tetap harus dibangun sebagai kustomisasi berat. Evaluasi ini perlu dilakukan sebelum sprint pertama.

---

## 16. Kepatuhan & Legal (Checklist Pra-Peluncuran)

| # | Item | Status |
|---|---|---|
| L1 | Badan hukum penyelenggara (yayasan/PT) ditetapkan | Terbuka |
| L2 | Pendaftaran PSE Lingkup Privat ke Komdigi (konfirmasi kewajiban dengan konsultan) | Terbuka |
| L3 | Privacy Notice, S&K, Kebijakan Refund, Kode Etik, Kebijakan Safeguarding | Terbuka |
| L4 | DPIA untuk pemrosesan data anak | Terbuka |
| L5 | Klasifikasi risiko & metode verifikasi usia sesuai PP Tunas / Permenkomdigi 9/2026 | Terbuka |
| L6 | Konfirmasi LPMQ untuk teks mushaf digital; lisensi audio murattal | Terbuka |
| L7 | Perjanjian pemrosesan data dengan vendor (video, storage, email, WhatsApp, payment) | Terbuka |
| L8 | Perjanjian kerja/kemitraan pengajar: honor, kepemilikan konten, kerahasiaan, safeguarding | Terbuka |
| L9 | Jika ada beasiswa dari dana publik: pemisahan rekening & kepatuhan izin penghimpunan dana | Terbuka |
| L10 | Prosedur respons insiden & pemberitahuan kebocoran data | Terbuka |

---

## 17. Rencana Rilis

### R0 — Pilot Manual (paralel dengan pengembangan)

1–2 cohort dengan WhatsApp, Zoom, Google Form, spreadsheet rubrik. Tujuannya menguji asumsi A1–A6 (§2.2) dan menyempurnakan rubrik serta kurikulum sebelum dikunci di sistem.

### R1 — Peluncuran (seluruh P0)

Peserta dewasa & remaja, kelas kelompok & privat, tes penempatan, learning room, setoran & koreksi, rubrik & ujian level, syahadah, presensi, booking privat, portal wali, pembayaran, honor, safeguarding, privasi inti, laporan inti.

### R2 — Penguatan (P1)

Zoom API & presensi otomatis, waitlist otomatis, bank soal, kalibrasi penilai, sampel QA, verifikasi sertifikat publik, ringkasan mingguan wali, promo, rekonsiliasi, pipeline teacher academy, tajwid berwarna, mode hemat data, transisi usia 18.

### R3 — Skala (P2)

Aplikasi native, offline penuh, diskusi kelas termoderasi, cicilan/auto-renew, disbursement honor otomatis, program tahfidz & kajian, paket B2B, segmen anak <13 (dengan produk khusus anak), bantuan AI untuk pra-koreksi bacaan.

---

## 18. Acceptance Criteria (R1)

### Akun & Wali
- [ ] Pengguna <13 tahun tidak dapat membuat akun.
- [ ] Akun remaja tidak dapat bertransaksi, bergabung kelas, atau mengunggah rekaman sebelum persetujuan wali tercatat.
- [ ] Persetujuan wali tersimpan dengan versi dokumen, waktu, dan identitas wali.
- [ ] Wali dapat melihat jadwal, kehadiran, dan ringkasan progres remaja yang ditautkan, dan tidak dapat melihat data peserta lain.

### Kelas & Booking
- [ ] Kelas tidak dapat menerima peserta melebihi kapasitas; batas keras 10.
- [ ] Kelas yang tidak memenuhi kuota minimum pada batas waktu berubah ke NOT_MET dan memicu tindakan yang dikonfigurasi.
- [ ] Pengajar tidak dapat terjadwal di dua sesi yang bertumpuk.
- [ ] Pembatalan privat mengikuti kebijakan, dan mutasi kredit tercatat di ledger.
- [ ] Aturan penugasan pengajar (§5.5) ditegakkan saat booking dan saat membuat kelas.

### Sesi Live
- [ ] Tombol masuk kelas hanya muncul bagi peserta terdaftar dan staf berwenang; link tidak muncul di halaman publik atau dalam HTML publik.
- [ ] Pengajar dapat menandai presensi setiap peserta, dan presensi memengaruhi Keterlibatan.

### Setoran & Penilaian
- [ ] Peserta dapat merekam, memutar ulang, dan mengirim setoran 5 menit dari Chrome Android dan Safari iOS.
- [ ] Upload yang terputus dilanjutkan tanpa merekam ulang.
- [ ] Pengajar dapat memberi skor rubrik, komentar bertanda waktu, dan balasan audio.
- [ ] Setoran yang melewati SLA tampil di dashboard musyrif.
- [ ] Peserta dapat membandingkan rekaman pertama dan terbaru.
- [ ] Kelulusan level mengikuti aturan §8.3 dan membutuhkan persetujuan musyrif.
- [ ] Syahadah terbit otomatis setelah kelulusan disetujui.

### Pembayaran & Honor
- [ ] Pembayaran QRIS, VA, dan e-wallet berhasil end-to-end di sandbox dan produksi.
- [ ] Webhook yang dikirim ulang tidak menggandakan enrollment atau kredit.
- [ ] Refund membutuhkan dua orang berbeda (pengaju & penyetuju).
- [ ] Laporan honor bulanan cocok dengan data sesi, presensi, dan koreksi.

### Privasi, Keamanan & Safeguarding
- [ ] Semua aset privat hanya dapat diakses melalui signed URL berumur pendek.
- [ ] Otorisasi peran ditegakkan di server untuk setiap endpoint.
- [ ] Audit log tidak dapat diubah melalui aplikasi.
- [ ] Peserta remaja tidak dapat mengirim pesan ke peserta lain.
- [ ] Laporan safeguarding dapat dibuat oleh peserta, wali, dan pengajar, dan hanya terlihat oleh petugas yang ditugaskan.
- [ ] Job retensi menghapus rekaman sesuai kebijakan dan mencatat hasilnya.

### Konten
- [ ] Teks Arab tampil RTL dengan font MSI di semua perangkat uji.
- [ ] Materi tidak dapat dipublikasikan tanpa persetujuan reviewer.

---

## 19. Metrik Keberhasilan

| Kategori | Metrik | Target awal (hipotesis) |
|---|---|---|
| Akuisisi | Daftar → tes penempatan | ≥50% |
| Konversi | Tes penempatan → bayar | ≥25% |
| Operasional | Fill rate kelas kelompok | ≥70% kapasitas |
| Operasional | Kelas NOT_MET | ≤20% |
| Mutu | Koreksi setoran dalam SLA 48 jam | ≥90% |
| Belajar | Retensi minggu ke-4 | ≥60% |
| Belajar | Kelulusan level pada percobaan pertama | ≥60% |
| Belajar | Peserta dengan kenaikan ≥1 tingkat rubrik per level | ≥70% |
| Lanjutan | Lulus level → daftar level berikutnya | ≥50% |
| Referral | Peserta baru dari referral | ≥20% |
| Kepercayaan | Insiden safeguarding tertangani sesuai SLA | 100% |
| Kepercayaan | Akses tanpa otorisasi | 0 |

---

## 20. Risiko & Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Membangun LMS lengkap sebelum validasi permintaan | Waktu & biaya terbuang | Pilot manual R0 paralel; urutkan P0 berdasarkan hasil pilot |
| Kelas kelompok sering tidak memenuhi kuota 5 | Kelas batal, peserta kecewa | Jadwal terbatas tapi pasti; penggabungan kelas; tawarkan privat sebagai alternatif |
| Mutu koreksi tidak konsisten antar pengajar | Kepercayaan turun | Rubrik + kalibrasi + sampel QA musyrif |
| Pengajar populer keluar membawa peserta | Kehilangan pendapatan & reputasi | Merek lembaga di depan, kepemilikan konten jelas, insentif retensi pengajar |
| Insiden dengan peserta remaja | Fatal bagi reputasi & hukum | Safeguarding P0, aturan sesama jenis, komunikasi terekam, rekaman sesi privat |
| Ketidakpatuhan PP Tunas / UU PDP | Sanksi, penonaktifan layanan | Konsultasi hukum, DPIA, desain berisiko rendah |
| Teks Al-Qur'an tidak sesuai standar | Kehilangan kepercayaan, isu regulasi | Sumber MSI resmi, konfirmasi LPMQ |
| Honor pengajar tidak sebanding dengan harga | Margin negatif | Model unit economics per format sebelum menetapkan harga; laporan margin per kelas |
| Peserta 30+ tidak nyaman dengan pengajar muda | Konversi rendah di segmen terbesar | Uji A3 di pilot; tampilkan sertifikasi & dewan pembina; opsi memilih pengajar |

---

## 21. Keputusan Terbuka

| # | Keputusan | Rekomendasi awal |
|---|---|---|
| O1 | Brand final | Nama kerja: Nahwa Institute |
| O2 | Badan hukum: yayasan atau PT | Menentukan pajak, donasi, dan perjanjian pengajar |
| O3 | Metode tahsin yang dipakai dan sertifikasinya | Pilih satu metode mapan agar rubrik & pelatihan konsisten |
| O4 | Harga per format & skema honor | Hitung unit economics per kelas dulu |
| O5 | Rekaman sesi privat remaja | Aktif, retensi 30 hari, akses insiden saja |
| O6 | Wali dapat mendengar rekaman setoran remaja? | Ringkasan skor ya; rekaman hanya bila remaja menyetujui |
| O7 | Salinan pesan pengajar ↔ remaja ke wali | Ringkasan otomatis; salinan penuh dapat diminta |
| O8 | Kelas kelompok dewasa: aturan pemisahan ikhwan/akhwat | Mengikuti kebijakan Dewan Pembina |
| O9 | LMS custom vs basis open-source | Lakukan spike teknis 1–2 minggu |
| O10 | Retensi final per kategori data | Diputuskan legal |
| O11 | Kebijakan refund (tenggat, persentase) | Tetapkan sebelum pre-sale pilot |
| O12 | Komposisi Dewan Pembina | Minimal satu ulama ahli qiraah/tahsin |

---

## Sumber & Dasar Regulasi

- UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi, khususnya Pasal 4 ayat (2) huruf e (data anak sebagai data spesifik) dan Pasal 25 (persetujuan orang tua/wali). Teks: https://id.wikisource.org/wiki/Halaman:UU_Nomor_27_Tahun_2022_Tentang_Perlindungan_Data_Pribadi.pdf/13
- PP No. 17 Tahun 2025 (PP Tunas) dan Permenkomdigi No. 9 Tahun 2026. Ringkasan ketentuan usia: https://smartlegal.id/legal-check-up/2026/04/17/pp-tunas-komdigi-sah-platform-anda-wajib-menyesuaikan/ ; https://www.metrotvnews.com/read/kj2CD9VR-pemerintah-membatasi-usia-anak-di-platform-digital-ini-aturannya ; persetujuan transaksi anak: https://teknologi.bisnis.com/read/20260509/266/1972594/pp-tunas-wajibkan-shopee-tiktok-cs-kantongi-izin-orang-tua-untuk-transaksi-anak
- PMA No. 44 Tahun 2016 tentang Penerbitan, Pentashihan, dan Peredaran Mushaf Al-Qur'an: https://www.peraturan.go.id/files/bn1605-2016.pdf
- Survei Bimas Islam Kemenag 2023 (42,4% membaca sesuai tajwid): https://www.metrotvnews.com/read/b2lCp4RO-252-ribu-guru-pai-di-seluruh-indonesia-bakal-diuji-kemampuan-baca-al-quran
- Survei Kemenag–Alvara 2025 (literasi Al-Qur'an per generasi): https://data.goodstats.id/statistic/gen-z-punya-literasi-al-quran-tertinggi-2025-6F8VK

> Seluruh persyaratan regulasi dalam dokumen ini harus divalidasi oleh konsultan hukum terhadap model bisnis final, aktivitas pemrosesan aktual, kelompok usia, dan vendor sebelum peluncuran produksi.
