# PLAN — Integrasi Silabus Mengajar ke Nahwa

> **Pembaruan 15 Des 2026:** kurikulum dewasa di dokumen ini (Fase 4) digantikan oleh [SILABUS_Dewasa.md](SILABUS_Dewasa.md). Bagian anak tetap berlaku.

**Status:** Draft untuk dieksekusi di Claude Code · **Tanggal:** 25 Nov 2026
**Sumber:** catatan tulisan tangan "Silabus Mengajar" (4 halaman) + audit repo `belajarislam` (migrasi s.d. `20261123000020`).

> Cara pakai di Claude Code: baca `CLAUDE.md` dulu, lalu kerjakan fase demi fase. Setiap fase = 1 migrasi + seed + UI + tes; `npm test`, `npm run typecheck`, `npm run lint` harus hijau sebelum lanjut. Keputusan bertanda **[KEPUTUSAN]** jangan diasumsikan — tanyakan ke Top.

---

## 1. Silabus (transkripsi terstruktur)

```yaml
pokok_pengembangan:
  tahsin:
    - mengenal_hijaiyah
    - mengenal_harakat
    - makharijul_dan_sifat_huruf
    - tajwid:              # "dibagi dalam beberapa bab"
        - nun_sukun_tanwin
        - mim_sukun
        - ghunnah
        - lam_tarif
        - mad
        - qalqalah
        - ra_dan_lam_jalalah
        - waqaf_ibtida
  agama_islam:
    akidah_akhlak:
      - rukun_islam
      - rukun_iman          # catatan: "ada juga ulul azmi"
      - mengenal_nabi_dan_malaikat
      - sifat_wajib_mustahil_allah
      - sifat_wajib_mustahil_nabi
      - asmaul_husna
      - bulan_hijriyah
      - adab_harian
      - kalimat_thayyibah
    fiqh:
      ibadah: [thaharah, salat, zakat, puasa, haji_umrah, qurban_aqiqah]
      muamalah: [jual_beli, sewa_menyewa, utang_piutang, kerja_sama_usaha, infak_sedekah_wakaf]
    tahfidz_doa_harian:
      tahfidz: [juz_30, surat_pilihan]
      doa_harian: [tidur_bangun, makan_selesai_makan, masuk_keluar_wc, masuk_keluar_masjid,
                   keluar_masuk_rumah, naik_kendaraan, kedua_orang_tua, niat_shalat_fardhu]
    ulumul_quran_hadits:
      - kewajiban_puasa_ramadhan
      - kewajiban_zakat
      - larangan_qaul_uff
      - isra_miraj
      - nuzulul_quran
      - makna_surat_asbabun_nuzul   # contoh: Al-Fil
    kisah_nabi_sejarah_islam: []    # komponen ke-5, belum dirinci
```

Total ±55 topik dalam 2 pilar, 9 komponen.

---

## 2. Assessment: Silabus vs Platform Saat Ini

### 2.1 Yang sudah cocok
| Silabus | Platform | Catatan |
|---|---|---|
| Tahsin 1–3 (hijaiyah, harakat, makhraj & sifat) | Level 0–3 program `tahsin`, kompetensi `huruf_harakat`, `makharij`, `sifat` | Cocok |
| Tahsin anak & dewasa | Level 10 "Tahsin Anak", 11 "Tahsin Dewasa" (`track=standard`) | Cocok |
| Pilar Agama Islam | Program `pai` (PAI Anak, PAI Dewasa) | Ada, tapi tipis (lihat gap) |
| Rencana per sesi | `level_session_plans` → disalin ke `class_session_plans` | Mesin sudah ada, tinggal diisi |
| Review konten akidah/hadis | Alur musyrif → peninjau akhir, label `hadith_source` | Siap dipakai |
| Kuis pemahaman | `quiz_questions` (MC, B/S, matching, tajwid_pick) | Cukup untuk PAI |
| Setoran hafalan | Recorder + koreksi + rubrik | Ada, tapi `feature.recitation=false` global |

### 2.2 Gap
| # | Gap | Dampak |
|---|---|---|
| G1 | **Tidak ada taksonomi topik.** Kurikulum hanya `program → level → module → lesson`. Tidak ada entitas "komponen/topik" lintas level. | Tidak bisa jawab "topik mana yang sudah/belum diajarkan", tidak bisa *spiral curriculum* (topik sama, kedalaman beda per segmen). |
| G2 | **PAI = 1 level × 8 sesi per segmen.** Silabus punya ±45 topik Agama Islam. | 8 sesi hanya menampung ±15–20% silabus. |
| G3 | **Rubrik 100% tilawah.** 7 kompetensi semuanya bacaan Qur'an. PAI tidak punya kompetensi; Penguasaan jatuh ke fallback `nilai sesi / 5` (0019). | Progres PAI tidak bermakna; ujian level PAI tidak punya dasar. |
| G4 | **Tajwid satu kompetensi gemuk.** Silabus memecah 8 bab. | Koreksi tidak bisa bilang "lemah di ikhfa, kuat di qalqalah"; radar kompetensi kurang informatif. |
| G5 | **Tidak ada pelacak hafalan.** Tahfidz juz 30, surat pilihan, 8 doa harian butuh checklist per item (belum/proses/lancar). | Pilar tahfidz-doa tidak terukur; orang tua (segmen anak) kehilangan laporan paling "terasa". |
| G6 | **Setoran dimatikan global.** `feature.recitation` satu saklar untuk semua program. | Tahfidz/doa harian tidak bisa pakai setoran tanpa menyalakan untuk semua. |
| G7 | **Dokumen drift.** PRD v2 & `CLAUDE.md` masih "remaja & dewasa, tahfidz menyusul, <13 di luar scope", padahal kode sudah punya segmen anak 3–6 th, PAI, keluarga/instansi. | Agen/engineer berikutnya akan membangun berdasarkan asumsi yang salah. |

### 2.3 Catatan kritis atas silabusnya sendiri (perlu dirapikan sebelum di-seed)
1. **Tidak ada dimensi usia/kedalaman.** "Larangan qaul uff" & kisah nabi cocok untuk anak; sewa-menyewa & kerja sama usaha untuk dewasa. Tiap topik perlu tag segmen + kedalaman.
2. **"Ulumul Qur'an-Hadits" salah label.** Isinya (kewajiban puasa, zakat, birrul walidain, Isra Mi'raj) adalah *ayat/hadis tematik + sirah*, bukan ulumul Qur'an. Hanya nuzulul Qur'an & asbabun nuzul yang ulumul Qur'an. Usul nama: **"Qur'an-Hadits Tematik"**.
3. **Tumpang tindih.** "Mengenal nabi & malaikat" ⊂ rukun iman; "ulul azmi" lebih pas di Kisah Nabi; "niat shalat fardhu" ⊂ fiqh salat (bukan doa harian); "bulan hijriyah" lebih pas di Sejarah Islam; "kewajiban puasa/zakat" juga ada di fiqh ibadah. Tentukan *rumah utama* tiap topik, yang lain jadi rujukan silang.
4. **Urutan tahsin.** Silabus: makhraj & sifat **sebelum** tajwid. Platform: Tajwid Dasar (L2) **sebelum** Makharij & Sifat (L3). **[KEPUTUSAN]** ikuti mana; tidak ada yang salah mutlak, tapi harus konsisten dengan metode tahsin yang dipilih (PRD O3).
5. **"Sifat wajib & mustahil" (pendekatan sifat 20)** adalah kerangka mazhab akidah tertentu. **[KEPUTUSAN]** manhaj akidah ditetapkan peninjau akhir dan ditulis eksplisit; ini sumber risiko reputasi terbesar di konten PAI.
6. **Komponen ke-5 (Kisah Nabi/Sejarah) masih kosong.**

---

## 3. Rencana Enhancement

### Fase 0 — Rapikan dokumen (tanpa kode)
- Update `CLAUDE.md` bagian pembuka: segmen anak (3–6, tanpa login, dikelola orang tua), remaja, dewasa; program Tahsin + PAI; paket keluarga/instansi.
- Tambahkan `docs/` ke referensi; tandai PRD v2 sebagai *partially superseded* sampai PRD v3.

### Fase 1 — Taksonomi topik (menutup G1)  · migrasi `2026112x000021_syllabus_topics.sql`
```sql
create table public.syllabus_topics (
  id          uuid primary key default gen_random_uuid(),
  parent_id   uuid references public.syllabus_topics (id) on delete restrict,
  code        text not null unique,          -- 'pai.fiqh.ibadah.thaharah'
  title       text not null,
  node_type   text not null check (node_type in ('pillar','component','subcomponent','topic')),
  segments    public.segment[] not null default '{}',   -- kosong = semua
  depth_note  jsonb not null default '{}',   -- {"child":"...", "adult":"..."} kedalaman per segmen
  sort_order  int not null default 0,
  active      boolean not null default true
);
create table public.level_session_plan_topics (plan_id uuid references public.level_session_plans on delete cascade,
  topic_id uuid references public.syllabus_topics, primary key (plan_id, topic_id));
create table public.lesson_topics (lesson_id uuid references public.lessons on delete cascade,
  topic_id uuid references public.syllabus_topics, primary key (lesson_id, topic_id));
```
- RLS: baca staf + pengajar; tulis `admin`/`content_reviewer` (pola sama dengan `competencies_author`).
- RPC `rpc_syllabus_coverage(p_program uuid, p_segment segment)` → per topik: jumlah rencana sesi, lesson terbit, kuis.
- Seed pohon dari §1 (dengan perbaikan §2.3 butir 2–3).
- UI `admin/konten` tab **Silabus**: pohon topik + heatmap cakupan (hijau = ada rencana sesi & lesson terbit, kuning = rencana saja, merah = kosong). Editor rencana sesi dapat memilih topik.
- Tes: topik tak bisa dihapus bila dipakai; coverage benar.

### Fase 2 — Kompetensi multi-domain & bab tajwid (G3, G4) · migrasi `…000022_competency_domains.sql`
- `competencies` tambah `domain text check (domain in ('tilawah','hafalan','pemahaman','praktik','adab'))` (backfill 7 yang ada = `tilawah`) dan `parent_id` (sub-kompetensi).
- Sub-kompetensi tajwid (parent `tajwid`): `tj_nun_sukun`, `tj_mim_sukun`, `tj_ghunnah`, `tj_lam_tarif`, `tj_qalqalah`, `tj_ra_lam_jalalah` (mad & waqaf sudah kompetensi sendiri).
  - Aturan: rubrik level boleh memakai induk **atau** anak; skor induk = min/rata-rata anak (**[KEPUTUSAN]**, usul: min, agar kelulusan tidak menutupi kelemahan).
- Kompetensi PAI: `pai_pemahaman` (kuis), `pai_hafalan` (setoran), `pai_praktik` (wudhu/shalat, dinilai live), `pai_adab` (observasi pengajar; **tidak** dipakai untuk kelulusan anak — hindari "menilai akhlak" anak secara angka).
- Template rubrik baru: "PAI Anak", "PAI Dewasa", "Tahfidz & Doa".
- Perbarui `fn_class_progress`: fallback `nilai sesi/5` hanya bila level tak punya kompetensi sama sekali.

### Fase 3 — Pelacak hafalan (G5, G6) · migrasi `…000023_memorization.sql`
```sql
create table public.memorization_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('surah','surah_range','dua')),
  code text not null unique,            -- 'surah.112', 'dua.makan'
  title text not null, title_ar text,
  quran_range jsonb,                    -- untuk surat (rujuk quran_ayahs/MSI)
  text_ar text, translation text,       -- untuk doa; label sumber hadis wajib
  source_note text, topic_id uuid references public.syllabus_topics,
  segments public.segment[] not null default '{}', sort_order int not null default 0);
create table public.memorization_progress (
  user_id uuid references public.profiles on delete cascade,
  item_id uuid references public.memorization_items,
  status text not null check (status in ('belum','proses','lancar','mutqin')) default 'belum',
  last_submission_id uuid references public.recitation_submissions,
  verified_by uuid references public.profiles, verified_at timestamptz,
  primary key (user_id, item_id));
```
- Status hanya naik ke `lancar`/`mutqin` lewat RPC pengajar (atau setoran berstatus *Diterima* yang ditautkan ke item).
- `assignments` tambah `memorization_item_id` (opsional).
- Saklar setoran **per program**: `programs.recitation_enabled boolean` (default ikut `feature.recitation`), ditegakkan di RPC setoran yang sekarang membaca setting global.
- Seed: 37 surat juz 30 + "surat pilihan" (**[KEPUTUSAN]** daftar), 8 doa harian (teks & sumber direview; niat shalat dipindah ke fiqh).
- UI: `belajar/hafalan` (grid item + status + tombol setor), `pengajar/kelas/[id]` tab Hafalan (matriks peserta × item), kartu ringkas di `wali/anak/[id]` ("5/8 doa harian lancar").
- Tes: anak tanpa login → progres dibaca orang tua via `is_guardian_of`; peserta tak bisa set status sendiri.

### Fase 4 — Restrukturisasi program PAI (G2)
- Tetap satu program `pai`, tetapi beberapa level per segmen, 8 sesi per level, topik dari Fase 1. Usulan pembagian (±45 topik):

| Level | Anak (3–6) | Dewasa |
|---|---|---|
| 1 | Akidah dasar: Allah, rukun Islam, rukun iman, kalimat thayyibah, adab harian | Akidah: syahadat, rukun iman, sifat Allah & nabi, asmaul husna |
| 2 | Doa harian 8 + adab (hafalan) | Fiqh ibadah: thaharah, salat (+niat), puasa |
| 3 | Kisah nabi & ulul azmi, Isra Mi'raj, nuzulul Qur'an | Fiqh ibadah: zakat, haji-umrah, qurban-aqiqah |
| 4 | Wudhu & shalat praktik, bulan hijriyah | Fiqh muamalah: jual beli, sewa, utang, syirkah, ZISWAF |
| 5 | — | Qur'an-Hadits tematik + sejarah Islam |

- Remaja (13–17): **[KEPUTUSAN]** pakai jalur dewasa dengan kedalaman `depth_note.minor`, atau jalur tersendiri.
- Juz 30 tidak dijadikan level; dijalankan sebagai **jalur hafalan berjalan** (Fase 3) di semua kelas.
- Seed `level_session_plans` + tautan topik untuk semua level di atas (konten status `draft`, wajib lewat review).

### Fase 5 — Konten & kuis
- Bank soal per komponen PAI (pakai tipe kuis yang ada); minimal 10 soal per level.
- Lesson mikro per topik (5–10 menit) dengan label konten yang benar (`hadith_source` + takhrij untuk hadis).
- Placement PAI tidak perlu tes; penempatan by segmen + usia.

### Fase 6 — Laporan
- Laporan orang tua mingguan: sesi dihadiri, topik yang dibahas (dari plan↔topic), hafalan naik status.
- Laporan admin: cakupan silabus per kelas berjalan (topik terjadwal vs terlaksana).

---

## 4. Urutan & estimasi kasar
| Fase | Isi | Ukuran |
|---|---|---|
| 0 | Dokumen | S |
| 1 | Taksonomi + coverage | M |
| 2 | Kompetensi domain + bab tajwid | M |
| 3 | Pelacak hafalan | L (nilai terbesar untuk segmen anak) |
| 4 | Restrukturisasi PAI + seed | M (bergantung keputusan) |
| 5–6 | Konten & laporan | berkelanjutan |

Prioritas jika waktu terbatas: **3 → 1 → 4 → 2**. Hafalan doa/juz 30 paling cepat terasa oleh orang tua dan paling jelas jadi pembeda dari "les ngaji biasa".

## 5. Keputusan terbuka
1. Urutan tahsin: makhraj & sifat sebelum atau sesudah tajwid dasar.
2. Manhaj akidah (sifat wajib/mustahil) & siapa peninjau akhirnya.
3. Skor induk kompetensi tajwid: min atau rata-rata sub-bab.
4. Daftar "surat pilihan".
5. Remaja: jalur PAI dewasa atau tersendiri.
6. Tahfidz: fitur di semua kelas, atau juga produk berbayar terpisah.
7. Rincian komponen Kisah Nabi / Sejarah Islam.

---

## 6. Log: penyesuaian copy publik (25 Nov 2026, sudah di repo)
- `src/lib/syllabus.ts` (baru): peta silabus statis untuk halaman publik. **Fase 1:** ganti sumbernya ke `syllabus_topics`.
- Beranda: badge & subjudul hero mencakup agama Islam; seksi baru `#materi` (2 pilar × komponen × topik); 3 FAQ baru (materi selain ngaji, hafalan, anak 3–6); kartu "Anak & keluarga", bagian orang tua, dan strip bukti disesuaikan.
- `/program`: intro dua program + daftar "Materi yang dipelajari" per kartu program.
- Header/footer: menu "Materi", tautan Tahsin & Agama Islam, teks WhatsApp & tagline.
- Metadata & manifest, panel kiri halaman daftar/masuk, glossary (+akidah, fiqh, muamalah, tahfidz, thaharah, asbabun nuzul; wali mencakup anak).
- **Belum diverifikasi:** `npm run typecheck`, `npm run lint`, `npm run build`, dan tampilan visual.
- **Cek konsistensi:** copy masih menonjolkan setoran rekaman & tes penempatan, padahal `feature.recitation` dan `feature.placement_test` default `false` (0018). Pastikan nilai di produksi; bila mati, sesuaikan hero, `CycleStory`, dan CTA "tes penempatan gratis".

---

## 7. Log implementasi (25 Nov 2026)

**Keputusan yang diambil Top:** skor induk tajwid = **min** sub-bab · remaja memakai **jalur PAI dewasa** (`curriculum.minor_follows_adult`) · surat pilihan = Al-Fatihah, Ayat Kursi, Al-Baqarah 285–286, Yasin 1–12, Al-Kahfi 1–10, Al-Mulk (dapat diubah admin).

| Fase | Wujud di repo |
|---|---|
| 0 | `CLAUDE.md` (segmen, program, konsep model baru); PRD v2 ditandai sebagian tidak berlaku |
| 1 | Migrasi `0022_syllabus_topics` (pohon ±70 node, tautan rencana sesi level/kelas & materi, hapus dicegah bila dipakai); `0025`: `rpc_syllabus_coverage`, `rpc_class_syllabus_progress`. UI: Admin → Konten → **Silabus & cakupan** (pohon + heatmap, CRUD topik), pemilih topik di editor rencana sesi (level & kelas). Halaman publik membaca silabus dari DB |
| 2 | Migrasi `0021` (sumber skor `live`, `quiz`) + `0023_competency_domains`: domain & sub-kompetensi `tj_*`, kompetensi PAI, template "PAI Anak/Dewasa", "Tahfidz & Doa", "Tajwid per bab", aturan adab anak, `rpc_score_live`, kuis → pemahaman. UI: pengajar → kelas → "Nilai kompetensi saat sesi" |
| 3 | Migrasi `0024_memorization` (item, progres, log, setoran tertaut item, `programs.recitation_enabled`). UI: `/belajar/hafalan`, matriks hafalan di `/pengajar/kelas/[id]?tab=hafalan`, kartu hafalan di `/wali/anak/[id]`, saklar setoran per program di form program |
| 4 | `seed.sql`: PAI Anak 1–4, PAI Dewasa 1–5 (8 sesi, topik tertaut, rubrik). Level baru **draf** |
| 5 | `seed.sql`: 10 soal/level PAI (90 soal) sebagai materi kuis **draf** + tautan topik |
| 6 | `rpc_learner_weekly_report` (kartu "7 hari terakhir" di halaman anak), `svc_enqueue_guardian_weekly` + template email `guardian_weekly` (cron housekeeping, hari Minggu WIB); cakupan per kelas di tab Silabus, halaman kelas admin & pengajar |

**Penyimpangan dari rencana:** cadangan "nilai sesi/5" pada Penguasaan **tetap** berlaku selama peserta belum punya skor rubrik apa pun (bukan hanya untuk level tanpa kompetensi). Alasan: produksi mematikan setoran, sehingga kelas Tahsin berjalan akan langsung turun ke 0% bila cadangan dicabut. Begitu pengajar memberi skor live/kuis/setoran, rubrik yang dipakai.

**Belum dikerjakan / perlu tindakan manusia:**
- Keputusan terbuka no. 1 (urutan tahsin), 2 (manhaj akidah & sifat wajib/mustahil — rencana sesi PAI Dewasa 1 sesi 5–6 menyebut "sesuai manhaj yang ditetapkan peninjau akhir"), 6 (tahfidz berbayar), 7 (rincian kisah nabi — diisi usulan awal: kisah para nabi, ulul azmi, sirah, khulafaur rasyidin, bulan hijriyah).
- Teks Arab, latin, arti, dan sumber 12 doa harian wajib ditinjau peninjau akhir (Admin → Konten → Silabus → "Teks doa menunggu tinjauan").
- Bank soal & level PAI baru masih draf: jalankan alur review musyrif → peninjau akhir, lalu terbitkan.
- Terapkan migrasi 0021–0025 ke Supabase remote dan jalankan ulang bagian PAI dari `supabase/seed.sql` (idempoten; menyesuaikan judul hanya bila belum diubah admin).
