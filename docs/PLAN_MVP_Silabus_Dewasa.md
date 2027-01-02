# Rencana: Platform yang Mewakili Silabus Dewasa

**Dibuat:** 17 Des 2026 · **Status:** disetujui; Fase 1 selesai (DB produksi sudah diperbarui, kode belum di-deploy), Fase 2 siap dijalankan
**Acuan isi:** [SILABUS_Dewasa.md](SILABUS_Dewasa.md) (12 kelas, 62 pertemuan)

## 1. Tujuan

Platform hanya menampilkan apa yang benar-benar diajarkan: dua program, masing-masing enam kelas berurutan, kelompok 4–10 orang, 60 menit, lewat Zoom. Peserta tahu posisinya, isi tiap pertemuan, syarat lulus, dan kelas berikutnya.

**Prinsip**
- Fitur di luar silabus **disembunyikan, tidak dihapus**. Kode dan tabelnya tetap ada.
- Yang disembunyikan juga ditolak di database, bukan hanya hilang dari menu.
- Data dummy lama diganti, karena isinya bertentangan dengan silabus.

## 2. Kondisi sekarang

| Temuan | Dampak |
|---|---|
| Migrasi 0030 dan seed silabus final belum diterapkan di produksi | Produksi masih menampilkan 3 tingkat per program versi 15 Des |
| 12 kelas di produksi semuanya data demo: level khusus 0–2, anak, remaja, keluarga, instansi, dan kurikulum lama | Tidak satu pun mewakili silabus baru |
| Level khusus Tahsin 0–3 dan "Tahsin Dewasa" lama masih terbit | Muncul di pilihan kelas, privat, dan rekomendasi tes penempatan |
| Hafalan punya menu utama, kartu dashboard, statistik, dan tab pengajar | Memberi kesan program tahfidz tersendiri dengan 43 item surat, padahal silabus hanya punya target hafalan di 3 kelas Agama Islam |
| Beranda menceritakan siklus "rekam setoran", padahal `feature.recitation` mati. Contohnya memakai "Level 1 — Membaca Lancar" | Menjanjikan fitur yang tidak ada |
| Pengajar masih melihat "Tugaskan ujian level" (rekaman) di samping "Uji capaian" | Dua jalur kelulusan; silabus hanya memakai uji langsung |
| Setelah lulus, peserta tidak diarahkan ke kelas berikutnya | Enam kelas berurutan tidak terasa sebagai satu jalur |
| Kelas baru belum punya materi terbit; kuis Agama Islam masih draf | Tab "Materi mandiri" kosong |

## 3. Nasib tiap fitur

| Fitur | Keputusan | Cara |
|---|---|---|
| Kelas kelompok, jadwal, link Zoom, presensi, catatan sesi | **Tetap** | Inti silabus |
| Uji capaian, persetujuan musyrif, sertifikat | **Tetap, diperkuat** | Satu-satunya jalur kelulusan |
| Tes penempatan rekaman | **Disembunyikan** (17 Des 2026) | Diganti trial 1-on-1; saklar `feature.placement_test` |
| Trial kelas | **Baru** | 30 menit, Rp50.000 (28 Des 2026), dipesan dan dibayar di platform; dipotong dari kelas pertama bila daftar paling lambat 7 hari setelah trial; hasilnya saran kelas tanpa skor rubrik |
| Pendaftaran, pembayaran, daftar tunggu, honor | **Tetap** | — |
| Pelacak hafalan (menu, kartu, tab pengajar, tinjauan teks doa) | **Sembunyikan** | Saklar baru `feature.memorization = false` |
| Setoran rekaman & ujian rekaman | **Sembunyikan** | `feature.recitation` sudah `false`; sisa tautan, teks, dan form ujian ikut disembunyikan |
| Privat 1-1 per kelas silabus | **Tetap** | Satu paket per level 21–26, jumlah pertemuan sama dengan kelasnya; admin yang menjadwalkan setelah lunas |
| Privat keluarga, instansi, kode gabung | **Sembunyikan** | `feature.private_group = false` |
| Saldo kredit & booking mandiri | **Sembunyikan** | `feature.private_credits = false` |
| Payment gateway | **Nonaktif** | `payment.mode = "manual"`: transfer, lalu admin/keuangan mengonfirmasi |
| Anak, remaja, wali | **Sudah disembunyikan** | Periksa ulang `/wali`, yang masih bisa dibuka lewat URL |
| Level khusus 0–4, kurikulum anak, kurikulum dewasa lama | **Arsipkan** | Setelah kelas demo lama dibersihkan |
| Rubrik kompetensi 1–4 | **Tetap, diturunkan** | Catatan perkembangan pengajar, bukan syarat lulus yang ditonjolkan |

**Hafalan yang tetap ada.** Agama Islam Menengah 2, Akhir 1, dan Akhir 2 mensyaratkan target hafalan. Pengajar tetap menandainya "target tercapai" di uji capaian. Daftar surah dan doa targetnya ditulis di rencana pertemuan, bukan di pelacak.

## 4. Tahapan

### Fase 1: Silabus dan saklar fitur
1. Terapkan migrasi 0030, lalu seed silabus, ke produksi.
2. Migrasi 0031: `feature.memorization`, `feature.private_group`, `feature.private_credits` (semua `false`), harga per pertemuan, dan pembayaran manual. RPC terkait menolak selama saklarnya mati. Migrasi 0032: silabus publik hanya memuat topik yang diajarkan di level terbit.
3. Sembunyikan menu, kartu, tab, dan form terkait untuk peserta, pengajar, musyrif, dan admin. URL langsung diarahkan ke dashboard.
4. Samakan nama program menjadi "Agama Islam" (di database masih "Pendidikan Agama Islam").

**Selesai bila:** tidak ada tautan ke hafalan, setoran, kredit, atau wali di peran mana pun, dan RPC-nya menolak saat dipanggil langsung.

### Fase 2: Data dummy baru
1. `supabase/demo/demo_reset.sql`: cadangkan ke skema `demo_backup`, lalu hapus kelas demo beserta sesi, order, dan kredit akun demo. Akun tidak dihapus.
2. `supabase/demo/demo_seed.sql`: isi sesuai tabel di §5.
3. Arsipkan level khusus 0–4, kurikulum anak, dan kurikulum dewasa lama.

Dua akun non-demo di produksi tidak disentuh. Satu-satunya pesanannya adalah pembayaran simulasi, jadi tidak ada uang yang perlu dikembalikan.

**Selesai bila:** semua kelas di produksi memakai level 21–26, dan seed demo aman dijalankan ulang.

### Fase 3: Halaman publik
1. **Halaman program:** tiap program tampil sebagai jalur enam kelas. Tiap kelas memuat jumlah pertemuan, durasi, materi, capaian, syarat lulus, dan jadwal yang sedang dibuka.
2. **Detail kelas:** tambah capaian, syarat lulus, dan prasyarat. Rencana per pertemuan sudah ada.
3. **Beranda:** siklus belajar menjadi trial → kelas Zoom → talaqqi & takrar → uji capaian → kelas berikutnya. Contoh kartu memakai nama kelas baru.
4. Bersihkan FAQ, footer, halaman masuk, metadata, gambar OG, dan istilah dari setoran, privat, dan "hafalan juz 30".

**Selesai bila:** semua klaim di halaman publik dapat ditelusuri ke silabus.

### Fase 4: Pengalaman peserta dan pengajar
**Peserta**
- Dashboard menampilkan jalur enam kelas dengan posisi saat ini. Statistik "Hafalan lancar" diganti "Capaian lulus".
- Setelah lulus, aksi utama menjadi "Lanjut ke [kelas berikutnya]". Akhir 2 menampilkan pesan selesai program.
- Tab kelas menjadi **Pertemuan**, **Capaian**, dan **Materi** (hanya muncul bila ada isinya).

**Pengajar**
- Tab kelas diurutkan: **Pertemuan & silabus**, **Uji capaian**, **Catatan & nilai**.
- Halaman sesi menampilkan materi pertemuan itu. Pada pertemuan terakhir muncul ajakan mengisi uji capaian.
- Uji capaian bisa diisi untuk semua peserta dalam satu tabel, bukan satu per satu.
- Form "Tugaskan ujian level" disembunyikan.

**Admin dan musyrif**
- Form kelas baru: pilih program dan kelas, lalu jumlah pertemuan, 60 menit, dan kuota 4–10 terisi otomatis.
- Teks syarat lulus di halaman musyrif mengikuti silabus: kehadiran minimal 75% dan semua capaian lulus.

**Selesai bila:** satu peserta demo dapat menjalani daftar → kelas → uji → sertifikat → tawaran kelas berikutnya tanpa bertemu fitur lain.

### Fase 5: Isi materi
1. Lengkapi tujuan dan bahan ajar untuk 62 pertemuan (30 Tahsin, 32 Agama Islam).
2. Susun 10 butir uji per kelas sebagai pegangan pengajar.
3. Tetapkan target hafalan dan teks doa untuk tiga kelas yang membutuhkannya.
4. Tinjau dan terbitkan kuis Agama Islam.

Isi agama disusun sebagai draf dan **wajib melewati peninjau akhir** sebelum terbit. Fase ini dapat berjalan sejajar dengan Fase 3–4.

## 5. Data dummy baru

Satu kelas untuk tiap level, dengan status yang beragam agar semua layar dapat diuji.

| Kelas | Kelompok | Status | Yang diuji |
|---|---|---|---|
| Tahsin Pemula 1 | Akhwat | Dibuka, 3 dari min. 4 | Kuota belum terpenuhi |
| Tahsin Pemula 2 | Ikhwan | Dibuka, masih ada kursi | Pendaftaran |
| Tahsin Menengah 1 | Ikhwan | Berjalan, pertemuan ke-2 dari 4 | Sesi dan presensi |
| Tahsin Menengah 2 | Akhwat | Terkonfirmasi | Menjelang mulai |
| Tahsin Akhir 1 | Akhwat | Berjalan, pertemuan terakhir | Pengisian uji capaian |
| Tahsin Akhir 2 | Ikhwan | Draf | Alur admin |
| Agama Islam Pemula 1 | Akhwat | Selesai, sebagian lulus | Sertifikat, tawaran kelas lanjut, uji ulang |
| Agama Islam Pemula 2 | Akhwat | Dibuka, masih ada kursi | Tujuan lanjutan dari Pemula 1 |
| Agama Islam Menengah 1 | Ikhwan | Terkonfirmasi, penuh | Daftar tunggu |
| Agama Islam Menengah 2 | Ikhwan | Berjalan | Target hafalan di uji capaian |
| Agama Islam Akhir 1 | Akhwat | Menunggu persetujuan musyrif | Antrean kelulusan |
| Agama Islam Akhir 2 | Ikhwan | Draf | Alur admin |

Semua sesi 60 menit. Jumlah pertemuan mengikuti level. Harga mengikuti §6. Ditambah satu order menunggu konfirmasi dan satu privat lunas menunggu jadwal.

## 6. Keputusan (17 Des 2026)

| Hal | Keputusan |
|---|---|
| Privat | Tetap ada, 1-1, per kelas silabus |
| Harga | Kelompok Rp50.000 per pertemuan (4 pertemuan = Rp200.000); privat Rp100.000 per pertemuan (4 pertemuan = Rp400.000, diubah 19 Des 2026). Diatur di `pricing.*_per_session` |
| Kelas kelompok | Mulai dengan kelas campuran, laki-laki dan perempuan sekelas (2 Jan 2027). Kelas khusus tetap bisa dibuat |
| Kredit | Tidak dipakai |
| Pembayaran | Manual dulu; petunjuk transfer di `payment.manual_instructions` |
| Data demo lama | Boleh dihapus setelah dicadangkan |

Belum diputuskan: urutan kelas wajib atau saran (usulan: saran), dan apakah Agama Islam selalu mulai dari Pemula 1 (usulan: ya, kecuali pengajar menyarankan lain).

## 7. Risiko

- **Urutan rilis.** Migrasi dan seed harus masuk sebelum deploy. Bila terbalik, kuis beranda dapat menyarankan kelas yang keliru.
- **Penghapusan data demo.** Beberapa tabel (pesanan, honor, hasil level) tidak ikut terhapus otomatis bersama kelasnya. Skrip perlu diuji di PGlite dan dijalankan dalam satu transaksi.
- **Kehadiran 75% di kelas pendek.** Pada kelas 4 pertemuan, peserta hanya boleh absen sekali.
- **Tes yang ada.** Tes hafalan, privat, dan setoran tetap dijalankan dengan saklar menyala, seperti pola `feature.family`, agar fiturnya tidak rusak selama disembunyikan.
