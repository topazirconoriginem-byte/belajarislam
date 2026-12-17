-- =============================================================================
-- Seed data awal (aman untuk produksi; tanpa akun pengguna).
-- PERHATIAN §13.1: potongan teks Arab di bawah adalah PLACEHOLDER untuk pengembangan.
-- Ganti dengan teks Mushaf Standar Indonesia dari sumber resmi LPMQ sebelum peluncuran (L6).
-- =============================================================================

insert into public.policy_documents (kind, version, title, body_md, published_at) values
  ('privacy_notice', '2026-11', 'Pemberitahuan Privasi', 'DRAF — wajib difinalisasi tim legal (checklist L3). Lihat ringkasan di /kebijakan/privasi.', now()),
  ('terms', '2026-11', 'Syarat & Ketentuan', 'DRAF — wajib difinalisasi tim legal (checklist L3).', now()),
  ('guardian_consent', '2026-11', 'Persetujuan Orang Tua/Wali', 'DRAF — persetujuan pemrosesan data pribadi anak (UU PDP Pasal 25).', now()),
  ('marketing', '2026-11', 'Persetujuan Pesan Promosi', 'Persetujuan terpisah untuk informasi program & promosi.', now()),
  ('teen_recording_share', '2026-11', 'Berbagi Rekaman Setoran dengan Wali', 'Peserta remaja mengizinkan wali mendengar rekaman setoran.', now())
on conflict (kind, version) do nothing;

insert into public.programs (id, slug, title, summary, status, sort_order) values
  ('00000000-0000-4000-8000-000000000001', 'tahsin', 'Tahsin Al-Qur''an', 'Belajar membaca Al-Qur''an dengan benar: dari mengenal huruf hingga tajwid.', 'published', 1)
on conflict (slug) do nothing;

insert into public.levels (program_id, number, title, focus, typical_learner, duration_weeks, status) values
  ('00000000-0000-4000-8000-000000000001', 0, 'Pengenalan Huruf', 'Huruf hijaiyah, harakat, sambung huruf', 'Pemula total', 8, 'published'),
  ('00000000-0000-4000-8000-000000000001', 1, 'Membaca Lancar', 'Bacaan bersambung, panjang-pendek dasar', 'Pemula yang sudah kenal huruf', 10, 'published'),
  ('00000000-0000-4000-8000-000000000001', 2, 'Tajwid Dasar', 'Nun/mim sukun, mad, qalqalah', 'Sudah lancar, tajwid lemah', 10, 'published'),
  ('00000000-0000-4000-8000-000000000001', 3, 'Tahsin Makharij & Sifat', 'Makhraj, sifat huruf, perbaikan detail', 'Ingin bacaan benar dan indah', 12, 'published'),
  ('00000000-0000-4000-8000-000000000001', 4, 'Tilawah Mutqin', 'Waqaf-ibtida'', kelancaran juz pilihan', 'Persiapan tahfidz', 12, 'published')
on conflict (program_id, number) do nothing;

-- Kompetensi relevan per level (§5.7), ambang kelulusan default 3
insert into public.level_competencies (level_id, competency_id, required, min_score)
select l.id, c.id, true, 3
  from public.levels l
  join public.competencies c on
       (l.number = 0 and c.code in ('huruf_harakat', 'makharij', 'kelancaran'))
    or (l.number = 1 and c.code in ('huruf_harakat', 'mad', 'kelancaran'))
    or (l.number = 2 and c.code in ('tajwid', 'mad', 'kelancaran', 'makharij'))
    or (l.number = 3 and c.code in ('makharij', 'sifat', 'tajwid', 'mad'))
    or (l.number = 4 and c.code in ('tajwid', 'mad', 'kelancaran', 'waqaf'))
 where l.program_id = '00000000-0000-4000-8000-000000000001'
on conflict do nothing;

-- Contoh rencana 8 sesi Level 1 (template; disalin ke kelas baru, bisa diubah admin)
insert into public.level_session_plans (level_id, seq, title, summary)
select l.id, x.seq, x.title, x.summary
  from public.levels l
  cross join (values
    (1, 'Orientasi & tes bacaan awal', 'Kenalan, target kelas, dan membaca singkat untuk memetakan kebutuhan.'),
    (2, 'Harakat & tanwin', 'Membaca fathah, kasrah, dhammah, dan tanwin dengan tepat.'),
    (3, 'Sukun & tasydid', 'Huruf mati dan huruf bertasydid dalam kata bersambung.'),
    (4, 'Mad thabi''i', 'Panjang dua harakat: alif, wawu, ya'' sebagai huruf mad.'),
    (5, 'Bacaan bersambung', 'Melatih kelancaran membaca ayat pendek tanpa terputus.'),
    (6, 'Lam jalalah & alif lam', 'Membedakan qamariyah dan syamsiyah serta tebal-tipis lafaz Allah.'),
    (7, 'Latihan surat pendek', 'Praktik membaca surat-surat pendek dengan koreksi langsung.'),
    (8, 'Evaluasi akhir', 'Setoran akhir dan umpan balik kesiapan naik level.')
  ) as x(seq, title, summary)
 where l.program_id = '00000000-0000-4000-8000-000000000001' and l.number = 1
on conflict (level_id, seq) do nothing;

insert into public.quran_sources (name, version, tashih_status, license_note, is_default)
select 'PLACEHOLDER — ganti dengan sumber MSI resmi', 'dev', 'belum_dikonfirmasi', 'Konfirmasi LPMQ (PMA 44/2016) & lisensi murattal sebelum produksi', true
where not exists (select 1 from public.quran_sources where is_default);

-- Potongan tes penempatan bertingkat (§5.6) — placeholder, ganti dengan teks MSI
insert into public.placement_passages (program_id, tier, title, text_ar, hint, sort_order)
select * from (values
  ('00000000-0000-4000-8000-000000000001'::uuid, 0, 'Tingkat 0 — Huruf hijaiyah', 'ا ب ت ث ج ح خ د ذ ر ز س ش ص', 'Sebutkan nama huruf satu per satu', 1),
  ('00000000-0000-4000-8000-000000000001', 1, 'Tingkat 1 — Harakat', 'بَ بِ بُ ، تَ تِ تُ ، كَتَبَ ، جَلَسَ', 'Baca dengan harakat yang tepat', 2),
  ('00000000-0000-4000-8000-000000000001', 2, 'Tingkat 2 — Bacaan bersambung', 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ', 'Placeholder — ganti dengan teks MSI', 3),
  ('00000000-0000-4000-8000-000000000001', 3, 'Tingkat 3 — Tajwid', 'قُلْ هُوَ اللَّهُ أَحَدٌ', 'Placeholder — ganti dengan teks MSI', 4),
  ('00000000-0000-4000-8000-000000000001', 4, 'Tingkat 4 — Mad & waqaf', 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ', 'Placeholder — ganti dengan teks MSI', 5)
) v(program_id, tier, title, text_ar, hint, sort_order)
where not exists (select 1 from public.placement_passages where code is null);

-- Paket privat (§5.4) — harga contoh; tetapkan setelah unit economics (O4)
insert into public.products (kind, name, credits, validity_days, price_idr)
select * from (values
  ('private_credits'::public.product_kind, 'Privat 4 sesi', 4, 45, 400000::bigint),
  ('private_credits'::public.product_kind, 'Privat 8 sesi', 8, 75, 760000::bigint),
  ('private_credits'::public.product_kind, 'Privat 12 sesi', 12, 100, 1080000::bigint)
) v(kind, name, credits, validity_days, price_idr)
where not exists (select 1 from public.products where kind = 'private_credits');

-- Skema honor default lembaga (FR-HON-01) — angka contoh
insert into public.honor_schemes (per_group_session_idr, per_private_session_idr, per_review_idr, per_exam_idr, effective_from)
select 120000, 70000, 5000, 25000, '2026-01-01'
where not exists (select 1 from public.honor_schemes where teacher_id is null and level_id is null);

-- Latin & arti potongan tes penempatan (teks Arab selalu disertai latin)
update public.placement_passages set translit = v.translit, translation_id = v.tr
  from (values
    (0, 'alif, ba, ta, tsa, jim, ha, kha, dal, dzal, ra, zai, sin, syin, shad', 'Urutan huruf hijaiyah (huruf Arab).'),
    (1, 'ba bi bu, ta ti tu, kataba, jalasa', 'Latihan tanda baca: "kataba" = ia menulis, "jalasa" = ia duduk.'),
    (2, 'bismillāhir-raḥmānir-raḥīm', 'Dengan nama Allah Yang Maha Pengasih, Maha Penyayang.'),
    (3, 'qul huwallāhu aḥad', 'Katakanlah: Dialah Allah, Yang Maha Esa.'),
    (4, 'al-ḥamdu lillāhi rabbil-‘ālamīn', 'Segala puji bagi Allah, Tuhan seluruh alam.')
  ) as v(tier, translit, tr)
 where placement_passages.tier = v.tier and placement_passages.translit is null and placement_passages.code is null;

-- =============================================================================
-- Program siap jalan (2026-11): Tahsin Al-Qur'an & Pendidikan Agama Islam,
-- masing-masing kurikulum standar untuk Anak 3–6 th dan Dewasa 18+.
-- Level 0–4 Tahsin = kelas khusus berjenjang (track 'special').
-- =============================================================================
insert into public.programs (id, slug, title, summary, status, sort_order) values
  ('00000000-0000-4000-8000-000000000002', 'pai', 'Agama Islam', 'Akidah, fiqh, akhlak, muamalah, dan doa harian.', 'published', 2)
on conflict (slug) do nothing;

insert into public.levels (program_id, number, title, focus, typical_learner, duration_weeks, session_count, track, segment, status) values
  ('00000000-0000-4000-8000-000000000001', 10, 'Tahsin Anak', 'Mengenal huruf hijaiyah lewat lagu, gambar & permainan', 'Anak 3–6 tahun, didampingi orang tua', 8, 8, 'standard', 'child', 'published'),
  ('00000000-0000-4000-8000-000000000001', 11, 'Tahsin Dewasa', 'Makhraj, harakat, bacaan bersambung, tajwid dasar', 'Dewasa 18+ dari pemula hingga lancar', 8, 8, 'standard', 'adult', 'published')
on conflict (program_id, number) do nothing;

-- Rencana 8 sesi per kurikulum standar (template; disalin ke kelas & bisa diubah admin per kelas)
insert into public.level_session_plans (level_id, seq, title, summary)
select l.id, x.seq, x.title, x.summary
  from public.levels l
  join (values
    ('00000000-0000-4000-8000-000000000001'::uuid, 10, 1, 'Kenalan & huruf alif–ba–ta', 'Perkenalan dengan ustadzah, lagu hijaiyah, mengenal alif, ba, ta.'),
    ('00000000-0000-4000-8000-000000000001', 10, 2, 'Huruf tsa–jim–ha–kha', 'Mengenal bentuk & bunyi lewat gambar dan tebak huruf.'),
    ('00000000-0000-4000-8000-000000000001', 10, 3, 'Huruf dal–dzal–ra–zai', 'Membedakan huruf yang mirip dengan permainan pasangan.'),
    ('00000000-0000-4000-8000-000000000001', 10, 4, 'Huruf sin–syin–shad–dhad', 'Latihan bunyi desis dan tebal-tipis secara sederhana.'),
    ('00000000-0000-4000-8000-000000000001', 10, 5, 'Huruf tha–zha–‘ain–ghain', 'Bermain kartu huruf dan menirukan bunyi.'),
    ('00000000-0000-4000-8000-000000000001', 10, 6, 'Huruf fa–qaf–kaf–lam', 'Mewarnai huruf dan menyebutkan namanya.'),
    ('00000000-0000-4000-8000-000000000001', 10, 7, 'Huruf mim–nun–wau–ha–ya', 'Menyelesaikan 28 huruf; lagu hijaiyah lengkap.'),
    ('00000000-0000-4000-8000-000000000001', 10, 8, 'Pentas kecil & apresiasi', 'Anak menyebutkan huruf hijaiyah; orang tua menerima catatan perkembangan.'),
    ('00000000-0000-4000-8000-000000000001', 11, 1, 'Orientasi & tes bacaan awal', 'Kenalan, target kelas, dan membaca singkat untuk memetakan kebutuhan.'),
    ('00000000-0000-4000-8000-000000000001', 11, 2, 'Makharijul huruf', 'Tempat keluar huruf: tenggorokan, lidah, bibir, rongga mulut.'),
    ('00000000-0000-4000-8000-000000000001', 11, 3, 'Harakat, tanwin & sukun', 'Membaca harakat dan tanwin dengan panjang yang tepat.'),
    ('00000000-0000-4000-8000-000000000001', 11, 4, 'Mad thabi''i', 'Panjang dua harakat dan huruf-huruf mad.'),
    ('00000000-0000-4000-8000-000000000001', 11, 5, 'Hukum nun sukun & tanwin', 'Izhar, idgham, iqlab, ikhfa'' dengan contoh di juz 30.'),
    ('00000000-0000-4000-8000-000000000001', 11, 6, 'Hukum mim sukun & qalqalah', 'Ikhfa'' syafawi, idgham mimi, izhar syafawi, qalqalah.'),
    ('00000000-0000-4000-8000-000000000001', 11, 7, 'Praktik surat pendek', 'Membaca surat-surat pendek dengan koreksi langsung.'),
    ('00000000-0000-4000-8000-000000000001', 11, 8, 'Evaluasi & rencana lanjut', 'Bacaan akhir, umpan balik, dan rekomendasi kelas berikutnya.')
  ) as x(program_id, number, seq, title, summary) on x.program_id = l.program_id and x.number = l.number
on conflict (level_id, seq) do nothing;

-- Paket privat dinamis (contoh harga; ubah di Admin → Katalog → Harga)
insert into public.products (kind, name, description, credits, validity_days, price_idr, audience, max_participants, session_minutes, segment)
select * from (values
  ('private_credits'::public.product_kind, 'Privat Anak 1-1 · 8 sesi', 'Sesi 30 menit untuk anak 3–6 tahun, didampingi orang tua.', 8, 75, 640000::bigint, 'individual', 1, 30, 'child'::public.segment),
  ('private_credits'::public.product_kind, 'Privat Keluarga · 8 sesi', 'Hingga 4 orang dewasa belajar bersama dalam satu sesi.', 8, 90, 1200000::bigint, 'family', 4, 60, null::public.segment),
  ('private_credits'::public.product_kind, 'Privat Instansi · 12 sesi', 'Untuk kantor/komunitas hingga 20 peserta. Jadwal & tagihan diatur admin.', 12, 120, 6000000::bigint, 'corporate', 20, 90, 'adult'::public.segment)
) v(kind, name, description, credits, validity_days, price_idr, audience, max_participants, session_minutes, segment)
where not exists (select 1 from public.products p where p.name = v.name);


-- =============================================================================
-- PAI berjenjang (docs/PLAN_Silabus_Mengajar.md Fase 4–5): beberapa level per segmen,
-- 8 sesi/level, topik dari syllabus_topics. Remaja memakai jalur dewasa (kebijakan
-- curriculum.minor_follows_adult). Level baru berstatus DRAF: terbitkan setelah ditinjau.
-- Nomor: anak 1–4, dewasa 11–15 (kurikulum standar menampilkan judul, bukan nomor).
-- =============================================================================

-- Instalasi lama: "PAI Dewasa" bernomor 2 → 11; judul lama → judul berjenjang (hanya bila belum diubah admin)
update public.levels set number = 11
 where program_id = '00000000-0000-4000-8000-000000000002' and number = 2 and segment = 'adult'
   and not exists (select 1 from public.levels x where x.program_id = '00000000-0000-4000-8000-000000000002' and x.number = 11);
update public.levels l set title = v.new_title, focus = v.focus
  from (values (1, 'PAI Anak', 'PAI Anak 1 · Mengenal Allah', 'Allah Maha Pencipta, rukun Islam & iman, kalimat thayyibah, adab harian'),
               (11, 'PAI Dewasa', 'PAI Dewasa 1 · Akidah', 'Syahadat, rukun iman, sifat Allah & rasul, asmaul husna')) as v(num, old_title, new_title, focus)
 where l.program_id = '00000000-0000-4000-8000-000000000002' and l.number = v.num and l.title = v.old_title;

insert into public.levels (program_id, number, title, focus, typical_learner, duration_weeks, session_count, track, segment, status) values
  ('00000000-0000-4000-8000-000000000002', 1, 'PAI Anak 1 · Mengenal Allah', 'Allah Maha Pencipta, rukun Islam & iman, kalimat thayyibah, adab harian', 'Anak 3–6 tahun, didampingi orang tua', 8, 8, 'standard', 'child', 'published'),
  ('00000000-0000-4000-8000-000000000002', 2, 'PAI Anak 2 · Doa harian & adab', 'Hafalan doa sehari-hari dan adab yang menyertainya', 'Anak 3–6 tahun, didampingi orang tua', 8, 8, 'standard', 'child', 'draft'),
  ('00000000-0000-4000-8000-000000000002', 3, 'PAI Anak 3 · Kisah nabi', 'Kisah para nabi & ulul azmi, Isra Mi''raj, turunnya Al-Qur''an', 'Anak 3–6 tahun, didampingi orang tua', 8, 8, 'standard', 'child', 'draft'),
  ('00000000-0000-4000-8000-000000000002', 4, 'PAI Anak 4 · Wudhu & shalat', 'Praktik wudhu dan shalat, puasa untuk anak, bulan hijriyah', 'Anak 3–6 tahun, didampingi orang tua', 8, 8, 'standard', 'child', 'draft'),
  ('00000000-0000-4000-8000-000000000002', 11, 'PAI Dewasa 1 · Akidah', 'Syahadat, rukun iman, sifat Allah & rasul, asmaul husna', 'Dewasa 18+ & remaja', 8, 8, 'standard', 'adult', 'published'),
  ('00000000-0000-4000-8000-000000000002', 12, 'PAI Dewasa 2 · Thaharah, shalat & puasa', 'Fiqh ibadah: bersuci, shalat (termasuk niat), puasa', 'Dewasa 18+ & remaja', 8, 8, 'standard', 'adult', 'draft'),
  ('00000000-0000-4000-8000-000000000002', 13, 'PAI Dewasa 3 · Zakat, haji & qurban', 'Fiqh ibadah: zakat, haji-umrah, qurban-aqiqah', 'Dewasa 18+ & remaja', 8, 8, 'standard', 'adult', 'draft'),
  ('00000000-0000-4000-8000-000000000002', 14, 'PAI Dewasa 4 · Muamalah', 'Jual beli, sewa, utang piutang, kerja sama usaha, infak-sedekah-wakaf', 'Dewasa 18+', 8, 8, 'standard', 'adult', 'draft'),
  ('00000000-0000-4000-8000-000000000002', 15, 'PAI Dewasa 5 · Qur''an-hadits tematik & sejarah', 'Ayat & hadits tematik, asbabun nuzul, sirah & khulafaur rasyidin', 'Dewasa 18+ & remaja', 8, 8, 'standard', 'adult', 'draft')
on conflict (program_id, number) do nothing;

-- Rencana sesi lama PAI Anak/Dewasa → versi berjenjang (hanya baris yang judulnya belum diubah admin)
update public.level_session_plans p set title = v.title, summary = v.summary
  from public.levels l, (values
    (1, 1, 'Allah Maha Pencipta', 'Allah Maha Pencipta', 'Mengenal Allah lewat ciptaan-Nya: langit, bumi, hewan, dan diri kita.'),
    (1, 2, 'Rukun Islam', 'Kalimat thayyibah', 'Basmalah, hamdalah, tasbih, takbir — kapan diucapkan.'),
    (1, 3, 'Rukun Iman', 'Rukun Islam', 'Lima rukun Islam dengan lagu dan gerakan.'),
    (1, 4, 'Doa sebelum & sesudah makan', 'Rukun iman (1): Allah & malaikat', 'Iman kepada Allah dan mengenal malaikat lewat cerita.'),
    (1, 5, 'Doa sebelum & bangun tidur', 'Rukun iman (2): kitab & rasul', 'Mengenal kitab-kitab Allah dan para rasul.'),
    (1, 6, 'Wudhu untuk anak', 'Rukun iman (3): hari akhir & takdir', 'Penjelasan sederhana tentang hari akhir dan takdir baik.'),
    (1, 7, 'Kisah Nabi Muhammad ﷺ kecil', 'Adab harian', 'Salam, minta izin, berterima kasih, dan adab makan.'),
    (1, 8, 'Adab kepada orang tua', 'Muraja''ah & apresiasi', 'Mengulang rukun Islam & iman; orang tua menerima catatan perkembangan.'),
    (11, 2, 'Thaharah', 'Rukun iman: Allah & malaikat', 'Iman kepada Allah dan malaikat beserta dalilnya.'),
    (11, 3, 'Shalat yang benar', 'Rukun iman: kitab & rasul', 'Kitab-kitab Allah, para rasul, dan kedudukan Al-Qur''an.'),
    (11, 4, 'Puasa & zakat', 'Hari akhir & takdir', 'Iman kepada hari akhir serta qada dan qadar.'),
    (11, 5, 'Akhlak kepada Allah & sesama', 'Sifat Allah', 'Sifat wajib, mustahil, dan jaiz bagi Allah (sesuai manhaj yang ditetapkan peninjau akhir).'),
    (11, 6, 'Muamalah sehari-hari', 'Sifat rasul', 'Sifat wajib, mustahil, dan jaiz bagi rasul.'),
    (11, 7, 'Keluarga sakinah', 'Asmaul husna', 'Mengenal dan menghayati nama-nama Allah yang indah.')
  ) as v(num, seq, old_title, title, summary)
 where l.id = p.level_id and l.program_id = '00000000-0000-4000-8000-000000000002' and l.number = v.num
   and p.seq = v.seq and p.title = v.old_title;

insert into public.level_session_plans (level_id, seq, title, summary)
select l.id, x.seq, x.title, x.summary
  from public.levels l
  join (values
    (1, 1, 'Allah Maha Pencipta', 'Mengenal Allah lewat ciptaan-Nya: langit, bumi, hewan, dan diri kita.'),
    (1, 2, 'Kalimat thayyibah', 'Basmalah, hamdalah, tasbih, takbir — kapan diucapkan.'),
    (1, 3, 'Rukun Islam', 'Lima rukun Islam dengan lagu dan gerakan.'),
    (1, 4, 'Rukun iman (1): Allah & malaikat', 'Iman kepada Allah dan mengenal malaikat lewat cerita.'),
    (1, 5, 'Rukun iman (2): kitab & rasul', 'Mengenal kitab-kitab Allah dan para rasul.'),
    (1, 6, 'Rukun iman (3): hari akhir & takdir', 'Penjelasan sederhana tentang hari akhir dan takdir baik.'),
    (1, 7, 'Adab harian', 'Salam, minta izin, berterima kasih, dan adab makan.'),
    (1, 8, 'Muraja''ah & apresiasi', 'Mengulang rukun Islam & iman; orang tua menerima catatan perkembangan.'),
    (2, 1, 'Doa tidur & bangun tidur', 'Hafalan doa dan adab sebelum tidur.'),
    (2, 2, 'Doa sebelum & sesudah makan', 'Hafalan doa makan; makan dengan tangan kanan sambil duduk.'),
    (2, 3, 'Doa masuk & keluar kamar mandi', 'Hafalan doa dan adab di kamar mandi.'),
    (2, 4, 'Doa keluar & masuk rumah', 'Hafalan doa dan mengucap salam saat masuk rumah.'),
    (2, 5, 'Doa masuk & keluar masjid', 'Hafalan doa dan adab di masjid.'),
    (2, 6, 'Doa naik kendaraan', 'Hafalan doa naik kendaraan dan adab di perjalanan.'),
    (2, 7, 'Doa untuk orang tua', 'Hafalan doa untuk orang tua; tidak berkata "ah" kepada mereka.'),
    (2, 8, 'Muraja''ah doa & apresiasi', 'Mengulang semua doa; orang tua menerima catatan hafalan.'),
    (3, 1, 'Nabi Adam ''alaihissalam', 'Manusia pertama dan pelajaran tentang taubat.'),
    (3, 2, 'Nabi Nuh ''alaihissalam', 'Kesabaran berdakwah dan kisah kapal besar. Mengenal ulul azmi.'),
    (3, 3, 'Nabi Ibrahim ''alaihissalam', 'Mencari Tuhan yang sebenarnya; kisah kurban.'),
    (3, 4, 'Nabi Musa ''alaihissalam', 'Keberanian membela kebenaran.'),
    (3, 5, 'Nabi Isa ''alaihissalam', 'Kasih sayang dan mukjizat dengan izin Allah.'),
    (3, 6, 'Nabi Muhammad ﷺ', 'Masa kecil dan akhlak mulia Rasulullah ﷺ.'),
    (3, 7, 'Isra Mi''raj', 'Perjalanan malam Rasulullah ﷺ dan perintah shalat.'),
    (3, 8, 'Turunnya Al-Qur''an & apresiasi', 'Malam turunnya Al-Qur''an; kisah pasukan bergajah (Al-Fil).'),
    (4, 1, 'Bersuci', 'Mengenal najis sederhana dan cara bersuci.'),
    (4, 2, 'Urutan wudhu', 'Urutan wudhu dengan lagu.'),
    (4, 3, 'Praktik wudhu', 'Praktik wudhu di depan pengajar, didampingi orang tua.'),
    (4, 4, 'Gerakan shalat', 'Berdiri, rukuk, sujud, duduk.'),
    (4, 5, 'Bacaan shalat pendek', 'Al-Fatihah dan bacaan pendek dalam shalat.'),
    (4, 6, 'Shalat lima waktu', 'Nama dan waktu shalat wajib.'),
    (4, 7, 'Bulan hijriyah & puasa', 'Nama-nama bulan Islam; mengenal Ramadhan dan latihan puasa anak.'),
    (4, 8, 'Praktik & apresiasi', 'Praktik wudhu dan shalat; orang tua menerima catatan perkembangan.'),
    (11, 1, 'Makna syahadat', 'Konsekuensi dua kalimat syahadat dalam kehidupan.'),
    (11, 2, 'Rukun iman: Allah & malaikat', 'Iman kepada Allah dan malaikat beserta dalilnya.'),
    (11, 3, 'Rukun iman: kitab & rasul', 'Kitab-kitab Allah, para rasul, dan kedudukan Al-Qur''an.'),
    (11, 4, 'Hari akhir & takdir', 'Iman kepada hari akhir serta qada dan qadar.'),
    (11, 5, 'Sifat Allah', 'Sifat wajib, mustahil, dan jaiz bagi Allah (sesuai manhaj yang ditetapkan peninjau akhir).'),
    (11, 6, 'Sifat rasul', 'Sifat wajib, mustahil, dan jaiz bagi rasul.'),
    (11, 7, 'Asmaul husna', 'Mengenal dan menghayati nama-nama Allah yang indah.'),
    (11, 8, 'Rangkuman & tanya jawab', 'Refleksi, tanya jawab, dan rencana belajar lanjutan.'),
    (12, 1, 'Air & najis', 'Macam air dan najis serta cara menyucikannya.'),
    (12, 2, 'Wudhu & tayamum', 'Syarat, rukun, sunnah, dan pembatal wudhu; tayamum.'),
    (12, 3, 'Mandi wajib', 'Sebab dan tata cara mandi wajib.'),
    (12, 4, 'Syarat & rukun shalat', 'Syarat sah, rukun, dan niat shalat fardhu.'),
    (12, 5, 'Pembatal shalat & sujud sahwi', 'Hal yang membatalkan shalat dan cara memperbaiki kekeliruan.'),
    (12, 6, 'Shalat berjamaah, jamak & qashar', 'Keutamaan berjamaah dan keringanan saat safar.'),
    (12, 7, 'Puasa Ramadhan', 'Syarat, rukun, pembatal, dan qadha puasa.'),
    (12, 8, 'Evaluasi & praktik', 'Praktik shalat dan tanya jawab.'),
    (13, 1, 'Zakat fitrah', 'Siapa wajib, kadar, dan waktu menunaikannya.'),
    (13, 2, 'Zakat mal', 'Harta yang dizakati dan syaratnya.'),
    (13, 3, 'Nishab & haul', 'Menghitung zakat penghasilan dan simpanan.'),
    (13, 4, 'Haji', 'Syarat, rukun, dan wajib haji.'),
    (13, 5, 'Umrah', 'Tata cara umrah dan bedanya dengan haji.'),
    (13, 6, 'Qurban', 'Hukum, waktu, dan ketentuan hewan qurban.'),
    (13, 7, 'Aqiqah', 'Ketentuan aqiqah dan hikmahnya.'),
    (13, 8, 'Evaluasi', 'Studi kasus dan tanya jawab.'),
    (14, 1, 'Prinsip muamalah', 'Hukum asal muamalah dan prinsip suka sama suka.'),
    (14, 2, 'Jual beli', 'Rukun, syarat, dan jual beli yang dilarang.'),
    (14, 3, 'Riba & gharar', 'Mengenali riba dan ketidakjelasan dalam transaksi.'),
    (14, 4, 'Sewa-menyewa', 'Akad ijarah dalam kehidupan sehari-hari.'),
    (14, 5, 'Utang piutang', 'Adab berutang, mencatat, dan melunasi.'),
    (14, 6, 'Kerja sama usaha', 'Syirkah dan mudharabah secara sederhana.'),
    (14, 7, 'Infak, sedekah, wakaf', 'Perbedaan dan keutamaannya.'),
    (14, 8, 'Studi kasus', 'Membahas transaksi sehari-hari peserta.'),
    (15, 1, 'Turunnya Al-Qur''an', 'Nuzulul Qur''an dan cara Al-Qur''an diturunkan.'),
    (15, 2, 'Asbabun nuzul', 'Memahami sebab turun ayat; contoh surat Al-Fil.'),
    (15, 3, 'Ayat kewajiban puasa', 'Kajian QS. Al-Baqarah 183–185.'),
    (15, 4, 'Ayat kewajiban zakat', 'Ayat dan hadits tentang zakat.'),
    (15, 5, 'Berbakti pada orang tua', 'Kajian QS. Al-Isra'' 23–24: larangan berkata "ah".'),
    (15, 6, 'Isra Mi''raj', 'Peristiwa dan hikmahnya.'),
    (15, 7, 'Sirah & khulafaur rasyidin', 'Fase Makkah-Madinah dan empat khalifah.'),
    (15, 8, 'Rangkuman', 'Refleksi dan rencana belajar lanjutan.')
  ) as x(number, seq, title, summary) on x.number = l.number and l.program_id = '00000000-0000-4000-8000-000000000002'
on conflict (level_id, seq) do nothing;

-- Tautan rencana sesi ↔ topik silabus (Tahsin & PAI)
insert into public.level_session_plan_topics (plan_id, topic_id)
select p.id, t.id
  from (values
    ('tahsin', 1, 2, 'tahsin.harakat.harakat_tanwin'), ('tahsin', 1, 3, 'tahsin.harakat.sukun_tasydid'), ('tahsin', 1, 4, 'tahsin.tajwid.mad'),
    ('tahsin', 1, 5, 'tahsin.harakat.bersambung'), ('tahsin', 1, 6, 'tahsin.tajwid.lam_tarif'), ('tahsin', 1, 6, 'tahsin.tajwid.ra_lam'),
    ('tahsin', 10, 1, 'tahsin.hijaiyah.bentuk'), ('tahsin', 10, 2, 'tahsin.hijaiyah.bunyi'), ('tahsin', 10, 3, 'tahsin.hijaiyah.mirip'),
    ('tahsin', 10, 4, 'tahsin.hijaiyah.bunyi'), ('tahsin', 10, 4, 'tahsin.makhraj.tebal_tipis'), ('tahsin', 10, 5, 'tahsin.hijaiyah.bunyi'),
    ('tahsin', 10, 6, 'tahsin.hijaiyah.bentuk'), ('tahsin', 10, 7, 'tahsin.hijaiyah.bentuk'),
    ('tahsin', 11, 2, 'tahsin.makhraj.tempat'), ('tahsin', 11, 3, 'tahsin.harakat.harakat_tanwin'), ('tahsin', 11, 3, 'tahsin.harakat.sukun_tasydid'),
    ('tahsin', 11, 4, 'tahsin.tajwid.mad'), ('tahsin', 11, 5, 'tahsin.tajwid.nun_sukun'), ('tahsin', 11, 6, 'tahsin.tajwid.mim_sukun'),
    ('tahsin', 11, 6, 'tahsin.tajwid.qalqalah'), ('tahsin', 11, 7, 'tahsin.harakat.bersambung'),
    ('pai', 1, 1, 'pai.akidah.rukun_iman'), ('pai', 1, 2, 'pai.akidah.kalimat_thayyibah'), ('pai', 1, 3, 'pai.akidah.rukun_islam'),
    ('pai', 1, 4, 'pai.akidah.nabi_malaikat'), ('pai', 1, 4, 'pai.akidah.rukun_iman'), ('pai', 1, 5, 'pai.akidah.rukun_iman'),
    ('pai', 1, 5, 'pai.akidah.nabi_malaikat'), ('pai', 1, 6, 'pai.akidah.rukun_iman'), ('pai', 1, 7, 'pai.akidah.adab_harian'),
    ('pai', 2, 1, 'pai.hafalan.doa.tidur'), ('pai', 2, 2, 'pai.hafalan.doa.makan'), ('pai', 2, 2, 'pai.akidah.adab_harian'),
    ('pai', 2, 3, 'pai.hafalan.doa.wc'), ('pai', 2, 4, 'pai.hafalan.doa.rumah'), ('pai', 2, 5, 'pai.hafalan.doa.masjid'),
    ('pai', 2, 6, 'pai.hafalan.doa.kendaraan'), ('pai', 2, 7, 'pai.hafalan.doa.orang_tua'), ('pai', 2, 7, 'pai.tematik.birrul_walidain'),
    ('pai', 3, 1, 'pai.sejarah.kisah_nabi'), ('pai', 3, 2, 'pai.sejarah.ulul_azmi'), ('pai', 3, 3, 'pai.sejarah.ulul_azmi'),
    ('pai', 3, 4, 'pai.sejarah.ulul_azmi'), ('pai', 3, 5, 'pai.sejarah.ulul_azmi'), ('pai', 3, 6, 'pai.sejarah.sirah'),
    ('pai', 3, 7, 'pai.tematik.isra_miraj'), ('pai', 3, 8, 'pai.tematik.nuzulul_quran'), ('pai', 3, 8, 'pai.tematik.asbabun_nuzul'),
    ('pai', 4, 1, 'pai.fiqh.ibadah.thaharah'), ('pai', 4, 2, 'pai.fiqh.ibadah.thaharah'), ('pai', 4, 3, 'pai.fiqh.ibadah.thaharah'),
    ('pai', 4, 4, 'pai.fiqh.ibadah.shalat'), ('pai', 4, 5, 'pai.fiqh.ibadah.shalat'), ('pai', 4, 6, 'pai.fiqh.ibadah.shalat'),
    ('pai', 4, 7, 'pai.sejarah.bulan_hijriyah'), ('pai', 4, 7, 'pai.fiqh.ibadah.puasa'),
    ('pai', 11, 1, 'pai.akidah.rukun_islam'), ('pai', 11, 2, 'pai.akidah.rukun_iman'), ('pai', 11, 2, 'pai.akidah.nabi_malaikat'),
    ('pai', 11, 3, 'pai.akidah.rukun_iman'), ('pai', 11, 3, 'pai.akidah.nabi_malaikat'), ('pai', 11, 4, 'pai.akidah.rukun_iman'),
    ('pai', 11, 5, 'pai.akidah.sifat_allah'), ('pai', 11, 6, 'pai.akidah.sifat_rasul'), ('pai', 11, 7, 'pai.akidah.asmaul_husna'),
    ('pai', 12, 1, 'pai.fiqh.ibadah.thaharah'), ('pai', 12, 2, 'pai.fiqh.ibadah.thaharah'), ('pai', 12, 3, 'pai.fiqh.ibadah.thaharah'),
    ('pai', 12, 4, 'pai.fiqh.ibadah.shalat'), ('pai', 12, 5, 'pai.fiqh.ibadah.shalat'), ('pai', 12, 6, 'pai.fiqh.ibadah.shalat'),
    ('pai', 12, 7, 'pai.fiqh.ibadah.puasa'),
    ('pai', 13, 1, 'pai.fiqh.ibadah.zakat'), ('pai', 13, 2, 'pai.fiqh.ibadah.zakat'), ('pai', 13, 3, 'pai.fiqh.ibadah.zakat'),
    ('pai', 13, 4, 'pai.fiqh.ibadah.haji_umrah'), ('pai', 13, 5, 'pai.fiqh.ibadah.haji_umrah'), ('pai', 13, 6, 'pai.fiqh.ibadah.qurban_aqiqah'),
    ('pai', 13, 7, 'pai.fiqh.ibadah.qurban_aqiqah'),
    ('pai', 14, 1, 'pai.fiqh.muamalah.jual_beli'), ('pai', 14, 2, 'pai.fiqh.muamalah.jual_beli'), ('pai', 14, 3, 'pai.fiqh.muamalah.jual_beli'),
    ('pai', 14, 4, 'pai.fiqh.muamalah.sewa'), ('pai', 14, 5, 'pai.fiqh.muamalah.utang'), ('pai', 14, 6, 'pai.fiqh.muamalah.syirkah'),
    ('pai', 14, 7, 'pai.fiqh.muamalah.ziswaf'),
    ('pai', 15, 1, 'pai.tematik.nuzulul_quran'), ('pai', 15, 2, 'pai.tematik.asbabun_nuzul'), ('pai', 15, 3, 'pai.tematik.wajib_puasa'),
    ('pai', 15, 4, 'pai.tematik.wajib_zakat'), ('pai', 15, 5, 'pai.tematik.birrul_walidain'), ('pai', 15, 6, 'pai.tematik.isra_miraj'),
    ('pai', 15, 7, 'pai.sejarah.sirah'), ('pai', 15, 7, 'pai.sejarah.khulafaur_rasyidin')
  ) as x(prog, num, seq, code)
  join public.programs pr on pr.slug = x.prog
  join public.levels l on l.program_id = pr.id and l.number = x.num
  join public.level_session_plans p on p.level_id = l.id and p.seq = x.seq
  join public.syllabus_topics t on t.code = x.code
on conflict do nothing;

-- =============================================================================
-- Silabus dewasa (docs/SILABUS_Dewasa.md): Tahsin 21–26, Agama Islam 21–26 (butuh migrasi 0030).
-- Kurikulum dewasa lama (Tahsin 11–14, PAI 11–18) diarsipkan sekali saja, hanya bila belum pernah dipakai kelas.
-- =============================================================================
update public.levels l set status = 'archived'
  from public.programs pr
 where pr.id = l.program_id and l.status <> 'archived'
   and ((pr.slug = 'tahsin' and l.number between 11 and 14 and l.title like 'Tahsin Dewasa%')
        or (pr.slug = 'pai' and l.number between 11 and 18 and (l.title like 'PAI Dewasa%' or l.title like 'Agama Islam Dewasa%')))
   and not exists (select 1 from public.classes c where c.level_id = l.id)
   and not exists (select 1 from public.levels n where n.program_id = l.program_id and n.number = 21);

insert into public.levels (program_id, number, title, focus, typical_learner, duration_weeks, session_count, track, segment, status, outcomes)
select pr.id, x.number, x.title, x.focus, x.learner, x.weeks, x.sessions, 'standard', 'adult', 'published', x.outcomes::jsonb
  from (values
    ('tahsin', 21, 'Tahsin Dewasa · Pemula 1', 'Huruf hijaiyah tunggal, fathah-kasrah-dhammah, dasar makhraj', 'Belum kenal huruf hijaiyah', 4, 4,
     '[{"key":"bacaan","title":"Huruf tunggal & harakat dasar","outcome":"Menyebut dan membedakan huruf hijaiyah tunggal berharakat fathah, kasrah, dan dhammah sesuai dasar makhraj.","method":"count","total":10,"min":8,"practice":false}]'),
    ('tahsin', 22, 'Tahsin Dewasa · Pemula 2', 'Huruf bersambung, tanwin, sukun, tasydid, dasar sifat huruf', 'Kenal huruf, masih terbata-bata', 4, 4,
     '[{"key":"bacaan","title":"Huruf bersambung & tanda baca","outcome":"Menyebut dan membedakan huruf bersambung serta tanwin, sukun, dan tasydid sesuai makhraj dan sifat dasarnya, lalu membaca kata dan ayat pendek.","method":"count","total":10,"min":8,"practice":false}]'),
    ('tahsin', 23, 'Tahsin Dewasa · Menengah 1', 'Nun sukun & tanwin, ghunnah musyaddadah', 'Sudah bisa membaca, tajwid belum rapi', 4, 4,
     '[{"key":"tajwid","title":"Tajwid terapan I","outcome":"Mempraktikkan izhar, idgham, iqlab, dan ikhfa'' pada nun sukun dan tanwin, serta ghunnah musyaddadah dengan dengung sekitar dua harakat pada ayat.","method":"count","total":10,"min":8,"practice":false}]'),
    ('tahsin', 24, 'Tahsin Dewasa · Menengah 2', 'Mim sukun, lam ta''rif, latihan gabungan', 'Sudah menguasai hukum nun sukun & tanwin', 4, 4,
     '[{"key":"tajwid","title":"Tajwid terapan II","outcome":"Mempraktikkan ikhfa'' syafawi dan idgham mimi dengan dengung sekitar dua harakat, izhar syafawi dengan jelas, serta membedakan lam qamariyah dan syamsiyah pada ayat.","method":"count","total":10,"min":8,"practice":false}]'),
    ('tahsin', 25, 'Tahsin Dewasa · Akhir 1', 'Mad asli & far''i, qalqalah', 'Sudah menguasai tajwid terapan', 5, 6,
     '[{"key":"tartil","title":"Mad & qalqalah","outcome":"Membedakan mad asli dan mad far''i serta menjaga kadar harakatnya, dan menerapkan qalqalah sughra, kubra, dan akbar secara tartil.","method":"count","total":10,"min":8,"practice":false}]'),
    ('tahsin', 26, 'Tahsin Dewasa · Akhir 2', 'Ra'' & lam jalalah, waqf & ibtida'', gharib, musykilat', 'Sudah menguasai mad dan qalqalah', 8, 8,
     '[{"key":"tartil","title":"Tajwid lanjutan, gharib & musykilat","outcome":"Menerapkan ra'' tebal-tipis dan lam jalalah, menentukan waqf dan ibtida'' yang menjaga makna ayat, serta membaca contoh gharib dan musykilat secara tartil.","method":"count","total":10,"min":8,"practice":false}]'),
    ('pai', 21, 'Agama Islam Dewasa · Pemula 1', 'Rukun Islam & iman, rasul & malaikat, sifat Allah, dasar bersuci', 'Ingin memulai dari dasar', 5, 6,
     '[{"key":"akidah_thaharah","title":"Akidah & dasar bersuci","outcome":"Menjelaskan rukun Islam dan rukun iman, mengenali malaikat dan lima nabi Ulul Azmi, memahami sifat wajib, mustahil, dan jaiz bagi Allah, serta mempraktikkan bersuci dari najis dan dasar wudhu.","method":"count","total":10,"min":8,"practice":true}]'),
    ('pai', 22, 'Agama Islam Dewasa · Pemula 2', 'Tayamum, mandi wajib, shalat, dasar puasa & zakat', 'Sudah mengenal rukun iman dan dasar wudhu', 5, 6,
     '[{"key":"ibadah","title":"Fiqh ibadah","outcome":"Mempraktikkan thaharah dan shalat dengan niat yang sah serta memahami ketentuan dasar ibadah pokok, termasuk puasa dan zakat.","method":"count","total":10,"min":8,"practice":true}]'),
    ('pai', 23, 'Agama Islam Dewasa · Menengah 1', 'Asmaul husna, adab, kalimat thayyibah, halal-haram & jual beli', 'Sudah memahami dasar akidah dan ibadah', 5, 6,
     '[{"key":"akhlak_muamalah","title":"Akhlak & jual beli","outcome":"Menghubungkan asmaul husna dengan sikap hidup, mengenali dasar penanggalan Hijriah, mempraktikkan adab harian dan kalimat thayyibah, serta menjelaskan prinsip dasar akad jual beli.","method":"count","total":10,"min":8,"practice":false}]'),
    ('pai', 24, 'Agama Islam Dewasa · Menengah 2', 'Riba & ijarah, hafalan Juz ''Amma, doa harian, Isra Mi''raj', 'Sudah memahami adab harian dan dasar jual beli', 5, 6,
     '[{"key":"muamalah_dalil","title":"Muamalah, dalil & sirah","outcome":"Menghindari praktik riba, menerapkan prinsip ijarah, serta mengaitkan ketentuan puasa dan zakat, larangan berkata \"uff\", dan ringkasan Isra Mi''raj dengan rujukannya.","method":"count","total":10,"min":8,"practice":false},{"key":"hafalan","title":"Tahfidz & doa harian","outcome":"Menghafal target surah atau ayat pendek Juz ''Amma dan doa harian terpilih dengan tertib.","method":"target","practice":false}]'),
    ('pai', 25, 'Agama Islam Dewasa · Akhir 1', 'Qard, syirkah & mudharabah, infak-sedekah-wakaf, awal hafalan pilihan', 'Sudah menyelesaikan tingkat Menengah', 4, 4,
     '[{"key":"muamalah","title":"Muamalah lanjutan","outcome":"Membedakan utang-piutang, kerja sama usaha, serta infak, sedekah, dan wakaf sesuai akad dan penyalurannya.","method":"count","total":10,"min":8,"practice":false},{"key":"hafalan","title":"Tahfidz & doa harian","outcome":"Memulai hafalan surah atau ayat pilihan dan doa perlindungan sesuai target modul.","method":"target","practice":false}]'),
    ('pai', 26, 'Agama Islam Dewasa · Akhir 2', 'Hafalan lanjutan, dzikir pagi-petang, kodifikasi Al-Qur''an, asbabun nuzul', 'Sudah menyelesaikan Akhir 1', 4, 4,
     '[{"key":"ulumul_quran","title":"Ulumul Qur''an & hadits","outcome":"Menjelaskan turunnya Al-Qur''an secara berangsur-angsur, kodifikasinya, dan kegunaan asbabun nuzul dalam memahami konteks ayat.","method":"count","total":10,"min":8,"practice":false},{"key":"hafalan","title":"Tahfidz & doa harian","outcome":"Menambah dan menjaga hafalan surah atau ayat serta dzikir pagi-petang sesuai target modul.","method":"target","practice":false}]')
  ) as x(prog, number, title, focus, learner, weeks, sessions, outcomes)
  join public.programs pr on pr.slug = x.prog
on conflict (program_id, number) do nothing;

-- Rencana sesi + topik. Topik hanya ditautkan saat rencana baru dibuat, agar suntingan admin tidak tertimpa.
create temp table _sp (prog text, num int, seq int, title text, summary text, topics text[]);
insert into _sp values
  ('tahsin', 21, 1, 'Huruf hijaiyah tunggal', 'Memetakan bacaan awal, lalu mengenal huruf alif sampai ya dan membedakan huruf yang mirip.', '{tahsin.hijaiyah.bentuk,tahsin.hijaiyah.bunyi,tahsin.hijaiyah.mirip}'),
  ('tahsin', 21, 2, 'Fathah, kasrah, dhammah', 'Membaca huruf tunggal dengan tiga harakat dasar.', '{tahsin.harakat.harakat_tanwin}'),
  ('tahsin', 21, 3, 'Dasar makhraj', 'Tempat keluar huruf, dilatih bertahap dengan talaqqi dan takrar.', '{tahsin.makhraj.tempat}'),
  ('tahsin', 21, 4, 'Takrar & uji capaian', 'Mengulang semua huruf berharakat, lalu sepuluh uji bacaan langsung.', '{tahsin.hijaiyah.bunyi,tahsin.harakat.harakat_tanwin,tahsin.makhraj.tempat}'),
  ('tahsin', 22, 1, 'Huruf bersambung', 'Bentuk huruf di awal, tengah, dan akhir kata.', '{tahsin.hijaiyah.bentuk,tahsin.harakat.bersambung}'),
  ('tahsin', 22, 2, 'Tanwin, sukun & tasydid', 'Membaca tanwin, huruf mati, dan huruf bertasydid dalam kata.', '{tahsin.harakat.harakat_tanwin,tahsin.harakat.sukun_tasydid}'),
  ('tahsin', 22, 3, 'Dasar sifat huruf', 'Karakter bunyi huruf dan latihan membaca kata.', '{tahsin.makhraj.sifat,tahsin.makhraj.tebal_tipis,tahsin.harakat.bersambung}'),
  ('tahsin', 22, 4, 'Membaca ayat pendek & uji capaian', 'Membaca kata dan ayat pendek, lalu sepuluh uji bacaan langsung.', '{tahsin.harakat.bersambung,tahsin.makhraj.tempat,tahsin.makhraj.sifat}'),
  ('tahsin', 23, 1, 'Izhar halqi & idgham', 'Izhar halqi, idgham bighunnah, dan idgham bilaghunnah.', '{tahsin.tajwid.nun_sukun}'),
  ('tahsin', 23, 2, 'Iqlab & ikhfa'' haqiqi', 'Mengganti dan menyamarkan bunyi nun sukun dan tanwin.', '{tahsin.tajwid.nun_sukun}'),
  ('tahsin', 23, 3, 'Ghunnah musyaddadah', 'Dengung nun dan mim bertasydid, sekitar dua harakat.', '{tahsin.tajwid.ghunnah}'),
  ('tahsin', 23, 4, 'Latihan ayat & uji capaian', 'Menerapkan semua hukum pada ayat, lalu sepuluh contoh bacaan.', '{tahsin.tajwid.nun_sukun,tahsin.tajwid.ghunnah}'),
  ('tahsin', 24, 1, 'Hukum mim sukun', 'Ikhfa'' syafawi, idgham mimi, dan izhar syafawi.', '{tahsin.tajwid.mim_sukun}'),
  ('tahsin', 24, 2, 'Lam ta''rif', 'Alif lam qamariyah (izhar) dan syamsiyah (idgham).', '{tahsin.tajwid.lam_tarif}'),
  ('tahsin', 24, 3, 'Latihan gabungan', 'Menerapkan semua hukum tajwid terapan pada ayat.', '{tahsin.tajwid.nun_sukun,tahsin.tajwid.mim_sukun,tahsin.tajwid.ghunnah,tahsin.tajwid.lam_tarif}'),
  ('tahsin', 24, 4, 'Uji capaian', 'Sepuluh contoh bacaan pada ayat dan rencana belajar berikutnya.', '{}'),
  ('tahsin', 25, 1, 'Mad thabi''i', 'Mad asli dan panjang dua harakat.', '{tahsin.tajwid.mad}'),
  ('tahsin', 25, 2, 'Mad far''i karena hamzah', 'Mad yang bertemu hamzah dan kadar panjangnya.', '{tahsin.tajwid.mad}'),
  ('tahsin', 25, 3, 'Mad far''i karena sukun', 'Mad yang bertemu sukun dan kadar panjangnya.', '{tahsin.tajwid.mad}'),
  ('tahsin', 25, 4, 'Qalqalah', 'Pantulan sughra, kubra, dan akbar.', '{tahsin.tajwid.qalqalah}'),
  ('tahsin', 25, 5, 'Latihan tartil', 'Menjaga kadar mad dan qalqalah dalam potongan ayat.', '{tahsin.tajwid.mad,tahsin.tajwid.qalqalah}'),
  ('tahsin', 25, 6, 'Uji capaian', 'Sepuluh titik uji pada potongan ayat atau maqra'' pendek.', '{}'),
  ('tahsin', 26, 1, 'Ra'' tebal & tipis', 'Kaidah tafkhim dan tarqiq pada huruf ra''.', '{tahsin.tajwid.ra_lam}'),
  ('tahsin', 26, 2, 'Lam jalalah & latihan ra''', 'Tebal-tipis lafaz Allah dan latihan ra'' dalam ayat.', '{tahsin.tajwid.ra_lam}'),
  ('tahsin', 26, 3, 'Waqf tamm, kafi & hasan', 'Memilih tempat berhenti yang menjaga makna.', '{tahsin.tajwid.waqaf}'),
  ('tahsin', 26, 4, 'Ibtida''', 'Memulai kembali bacaan dari tempat yang tepat.', '{tahsin.tajwid.waqaf}'),
  ('tahsin', 26, 5, 'Bacaan gharib I', 'Imalah, isymam, tas-hil, dan naql.', '{tahsin.tajwid.gharib}'),
  ('tahsin', 26, 6, 'Bacaan gharib II', 'Badal dan shilah khusus, saktah, serta nun wiqayah.', '{tahsin.tajwid.gharib}'),
  ('tahsin', 26, 7, 'Musykilat', 'Lafal yang rawan tertukar dan perubahan bacaan saat washal dan waqf.', '{tahsin.tajwid.musykilat}'),
  ('tahsin', 26, 8, 'Uji capaian', 'Sepuluh titik uji pada potongan ayat atau maqra'' pendek.', '{}'),
  ('pai', 21, 1, 'Rukun Islam & rukun iman', 'Makna lima rukun Islam dan enam rukun iman.', '{pai.akidah.rukun_islam,pai.akidah.rukun_iman}'),
  ('pai', 21, 2, 'Malaikat & tugasnya', 'Mengenal malaikat-malaikat utama dan tugasnya.', '{pai.akidah.nabi_malaikat}'),
  ('pai', 21, 3, '25 rasul & Ulul Azmi', 'Mengenal para rasul dan lima nabi Ulul Azmi.', '{pai.akidah.nabi_malaikat,pai.sejarah.ulul_azmi}'),
  ('pai', 21, 4, 'Sifat-sifat Allah', 'Sifat wajib, mustahil, dan jaiz bagi Allah.', '{pai.akidah.sifat_allah}'),
  ('pai', 21, 5, 'Najis & dasar wudhu', 'Bersuci dari najis dan praktik dasar wudhu.', '{pai.fiqh.ibadah.thaharah}'),
  ('pai', 21, 6, 'Uji capaian', 'Uji akidah dan praktik bersuci.', '{}'),
  ('pai', 22, 1, 'Tayamum & mandi wajib', 'Sebab dan tata cara tayamum serta mandi wajib.', '{pai.fiqh.ibadah.thaharah}'),
  ('pai', 22, 2, 'Syarat, rukun & niat shalat', 'Syarat sah, rukun, dan niat shalat fardhu.', '{pai.fiqh.ibadah.shalat}'),
  ('pai', 22, 3, 'Bacaan & pembatal shalat', 'Bacaan shalat dan hal yang membatalkannya.', '{pai.fiqh.ibadah.shalat}'),
  ('pai', 22, 4, 'Praktik shalat fardhu', 'Praktik lengkap dengan koreksi langsung.', '{pai.fiqh.ibadah.shalat}'),
  ('pai', 22, 5, 'Dasar puasa & zakat', 'Dasar kewajiban puasa Ramadan dan rukun zakat.', '{pai.fiqh.ibadah.puasa,pai.fiqh.ibadah.zakat}'),
  ('pai', 22, 6, 'Uji capaian', 'Uji kasus ibadah serta praktik thaharah dan shalat.', '{}'),
  ('pai', 23, 1, 'Asmaul husna', 'Makna nama-nama Allah dan penerapannya dalam emosi dan kepribadian.', '{pai.akidah.asmaul_husna}'),
  ('pai', 23, 2, 'Penanggalan Hijriah', 'Dasar dan makna penanggalan Hijriah (QS. Al-Isra'' 12).', '{pai.sejarah.bulan_hijriyah}'),
  ('pai', 23, 3, 'Adab harian & kalimat thayyibah', 'Birrul walidain, larangan berkata "uff" (QS. Al-Isra'' 23), serta tasbih, tahmid, tahlil, dan hauqalah.', '{pai.akidah.adab_harian,pai.akidah.kalimat_thayyibah,pai.tematik.birrul_walidain}'),
  ('pai', 23, 4, 'Prinsip halal-haram', 'Prinsip halal dan haram dalam perniagaan modern.', '{pai.fiqh.muamalah.halal_haram}'),
  ('pai', 23, 5, 'Jual beli', 'Rukun akad, syarat objek transaksi, dan hak khiyar.', '{pai.fiqh.muamalah.jual_beli}'),
  ('pai', 23, 6, 'Uji capaian', 'Sepuluh skenario harian atau transaksi.', '{}'),
  ('pai', 24, 1, 'Larangan riba', 'Mengenali dan menghindari riba (QS. Al-Baqarah 275).', '{pai.fiqh.muamalah.jual_beli}'),
  ('pai', 24, 2, 'Sewa-menyewa (ijarah)', 'Ketentuan upah, batas pemanfaatan barang, dan jasa tenaga kerja.', '{pai.fiqh.muamalah.sewa}'),
  ('pai', 24, 3, 'Hafalan surah pendek', 'Surah pilihan Juz ''Amma dengan makhraj yang benar.', '{pai.hafalan.tahfidz.juz_30}'),
  ('pai', 24, 4, 'Doa harian', 'Doa tidur dan bangun, keluar rumah, masuk masjid, dan sesudah shalat.', '{pai.hafalan.doa.tidur,pai.hafalan.doa.rumah,pai.hafalan.doa.masjid,pai.hafalan.doa.setelah_shalat}'),
  ('pai', 24, 5, 'Dalil ibadah, adab & Isra Mi''raj', 'Dalil puasa dan zakat, adab berucap kepada orang tua, serta hikmah Isra Mi''raj.', '{pai.tematik.wajib_puasa,pai.tematik.wajib_zakat,pai.tematik.birrul_walidain,pai.tematik.isra_miraj}'),
  ('pai', 24, 6, 'Uji capaian', 'Sepuluh butir uji dan pemeriksaan target hafalan.', '{}'),
  ('pai', 25, 1, 'Utang piutang (qard)', 'Ketentuan utang piutang dan menghindari riba pinjaman.', '{pai.fiqh.muamalah.utang}'),
  ('pai', 25, 2, 'Syirkah & mudharabah', 'Pembagian keuntungan dan penanggungan risiko.', '{pai.fiqh.muamalah.syirkah}'),
  ('pai', 25, 3, 'Infak, sedekah, wakaf & awal hafalan', 'Penyaluran harta dan wakaf berkelanjutan, lalu memulai hafalan surah pilihan.', '{pai.fiqh.muamalah.ziswaf,pai.hafalan.tahfidz.surat_pilihan}'),
  ('pai', 25, 4, 'Doa perlindungan & uji capaian', 'Doa perlindungan dan keselamatan, sepuluh kasus uji, serta pemeriksaan target hafalan.', '{pai.hafalan.doa.perlindungan,pai.hafalan.tahfidz.surat_pilihan}'),
  ('pai', 26, 1, 'Hafalan lanjutan & dzikir pagi-petang', 'Melanjutkan hafalan, misalnya Al-Mulk atau ayat tematik, dan dzikir ma''tsur.', '{pai.hafalan.tahfidz.surat_pilihan,pai.hafalan.doa.dzikir_pagi_petang}'),
  ('pai', 26, 2, 'Turunnya & kodifikasi Al-Qur''an', 'Hikmah wahyu turun berangsur-angsur (QS. Al-Furqan 32) dan sejarah pembukuannya.', '{pai.tematik.nuzulul_quran,pai.tematik.kodifikasi}'),
  ('pai', 26, 3, 'Asbabun nuzul', 'Latar belakang turunnya ayat untuk memahami konteks hukum.', '{pai.tematik.asbabun_nuzul}'),
  ('pai', 26, 4, 'Uji capaian', 'Sepuluh kasus atau contoh penerapan dan pemeriksaan target hafalan.', '{}');

with ins as (
  insert into public.level_session_plans (level_id, seq, title, summary)
  select l.id, s.seq, s.title, s.summary
    from _sp s join public.programs pr on pr.slug = s.prog
    join public.levels l on l.program_id = pr.id and l.number = s.num
  on conflict (level_id, seq) do nothing
  returning id, level_id, seq
)
insert into public.level_session_plan_topics (plan_id, topic_id)
select ins.id, t.id
  from ins join public.levels l on l.id = ins.level_id
  join public.programs pr on pr.id = l.program_id
  join _sp s on s.prog = pr.slug and s.num = l.number and s.seq = ins.seq
  join public.syllabus_topics t on t.code = any (s.topics)
on conflict do nothing;
drop table _sp;

-- Rubrik kurikulum standar — hanya untuk level yang belum punya rubrik sama sekali (tidak menimpa atur-an admin)
insert into public.level_competencies (level_id, competency_id, required, min_score, sort_order)
select l.id, c.id, x.required, x.min_score, x.ord
  from (values
    ('tahsin', 10, 'huruf_harakat', true, 2, 1), ('tahsin', 10, 'makharij', false, 2, 2),
    ('tahsin', 11, 'makharij', true, 3, 1), ('tahsin', 11, 'huruf_harakat', true, 3, 2), ('tahsin', 11, 'tajwid', true, 3, 3), ('tahsin', 11, 'mad', true, 3, 4),
    ('tahsin', 21, 'huruf_harakat', true, 3, 1), ('tahsin', 21, 'makharij', true, 3, 2),
    ('tahsin', 22, 'huruf_harakat', true, 3, 1), ('tahsin', 22, 'makharij', true, 3, 2), ('tahsin', 22, 'sifat', true, 3, 3),
    ('tahsin', 23, 'tj_nun_sukun', true, 3, 1), ('tahsin', 23, 'tj_ghunnah', true, 3, 2),
    ('tahsin', 24, 'tj_mim_sukun', true, 3, 1), ('tahsin', 24, 'tj_lam_tarif', true, 3, 2),
    ('tahsin', 25, 'mad', true, 3, 1), ('tahsin', 25, 'tj_qalqalah', true, 3, 2),
    ('tahsin', 26, 'tj_ra_lam', true, 3, 1), ('tahsin', 26, 'waqaf', true, 3, 2), ('tahsin', 26, 'tj_gharib', true, 3, 3),
    ('pai', 21, 'pai_pemahaman', true, 3, 1), ('pai', 21, 'pai_praktik', true, 3, 2),
    ('pai', 22, 'pai_pemahaman', true, 3, 1), ('pai', 22, 'pai_praktik', true, 3, 2),
    ('pai', 23, 'pai_pemahaman', true, 3, 1), ('pai', 23, 'pai_adab', false, 2, 2),
    ('pai', 24, 'pai_pemahaman', true, 3, 1), ('pai', 24, 'pai_hafalan', true, 3, 2),
    ('pai', 25, 'pai_pemahaman', true, 3, 1), ('pai', 25, 'pai_hafalan', true, 3, 2),
    ('pai', 26, 'pai_pemahaman', true, 3, 1), ('pai', 26, 'pai_hafalan', true, 3, 2),
    ('pai', 1, 'pai_pemahaman', true, 2, 1), ('pai', 1, 'pai_adab', false, 1, 2),
    ('pai', 2, 'pai_hafalan', true, 2, 1), ('pai', 2, 'pai_adab', false, 1, 2),
    ('pai', 3, 'pai_pemahaman', true, 2, 1), ('pai', 3, 'pai_adab', false, 1, 2),
    ('pai', 4, 'pai_praktik', true, 2, 1), ('pai', 4, 'pai_hafalan', true, 2, 2), ('pai', 4, 'pai_adab', false, 1, 3),
    ('pai', 11, 'pai_pemahaman', true, 3, 1),
    ('pai', 12, 'pai_pemahaman', true, 3, 1), ('pai', 12, 'pai_praktik', true, 3, 2),
    ('pai', 13, 'pai_pemahaman', true, 3, 1),
    ('pai', 14, 'pai_pemahaman', true, 3, 1),
    ('pai', 15, 'pai_pemahaman', true, 3, 1), ('pai', 15, 'pai_hafalan', false, 2, 2)
  ) as x(prog, num, code, required, min_score, ord)
  join public.programs pr on pr.slug = x.prog
  join public.levels l on l.program_id = pr.id and l.number = x.num
  join public.competencies c on c.code = x.code
 where not exists (select 1 from public.level_competencies e where e.level_id = l.id)
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- Bank soal pemahaman PAI (Fase 5): 10 soal per level, berstatus DRAF (lewat review
-- musyrif → peninjau akhir sebelum terbit). Skor kuis otomatis mengisi kompetensi
-- berdomain "pemahaman". mc = pilihan ganda (a, b, c, …), tf = benar/salah.
-- -----------------------------------------------------------------------------
create temp table _qb (num int, ord int, kind text, prompt text, opts text, ans text, expl text, topic text);
insert into _qb values
  (1, 1, 'mc', 'Siapa yang menciptakan langit dan bumi?', 'Allah|Manusia|Malaikat', 'a', 'Allah Maha Pencipta segala sesuatu.', 'pai.akidah.rukun_iman'),
  (1, 2, 'mc', 'Ada berapa rukun Islam?', '4|5|6', 'b', 'Rukun Islam ada lima.', 'pai.akidah.rukun_islam'),
  (1, 3, 'mc', 'Rukun Islam yang pertama adalah…', 'Shalat|Puasa|Mengucapkan dua kalimat syahadat', 'c', 'Syahadat adalah rukun Islam pertama.', 'pai.akidah.rukun_islam'),
  (1, 4, 'mc', 'Ada berapa rukun iman?', '5|6|7', 'b', 'Rukun iman ada enam.', 'pai.akidah.rukun_iman'),
  (1, 5, 'mc', 'Kalimat yang diucapkan sebelum makan adalah…', 'Bismillah|Alhamdulillah|Subhanallah', 'a', 'Kita memulai makan dengan menyebut nama Allah.', 'pai.akidah.kalimat_thayyibah'),
  (1, 6, 'mc', 'Setelah selesai makan kita mengucapkan…', 'Bismillah|Alhamdulillah|Astaghfirullah', 'b', 'Bersyukur dengan memuji Allah.', 'pai.akidah.kalimat_thayyibah'),
  (1, 7, 'mc', 'Malaikat yang menyampaikan wahyu kepada para nabi adalah…', 'Jibril|Mikail|Israfil', 'a', 'Malaikat Jibril menyampaikan wahyu.', 'pai.akidah.nabi_malaikat'),
  (1, 8, 'tf', 'Kita mengucapkan salam ketika bertemu teman.', null, 'benar', 'Mengucap salam adalah adab seorang muslim.', 'pai.akidah.adab_harian'),
  (1, 9, 'mc', 'Nabi terakhir adalah…', 'Nabi Musa|Nabi Muhammad ﷺ|Nabi Isa', 'b', 'Nabi Muhammad ﷺ adalah penutup para nabi.', 'pai.akidah.nabi_malaikat'),
  (1, 10, 'tf', 'Puasa Ramadhan termasuk rukun Islam.', null, 'benar', 'Puasa Ramadhan adalah rukun Islam keempat.', 'pai.akidah.rukun_islam'),
  (2, 1, 'mc', 'Doa "bismikallāhumma amūtu wa aḥyā" dibaca saat…', 'Sebelum tidur|Sebelum makan|Keluar rumah', 'a', 'Ini doa sebelum tidur.', 'pai.hafalan.doa.tidur'),
  (2, 2, 'mc', '"Ghufrānaka" dibaca ketika…', 'Masuk masjid|Keluar kamar mandi|Naik kendaraan', 'b', 'Ghufranaka dibaca setelah keluar kamar mandi.', 'pai.hafalan.doa.wc'),
  (2, 3, 'mc', 'Saat masuk masjid kita mendahulukan kaki…', 'Kanan|Kiri', 'a', 'Masuk masjid dengan kaki kanan.', 'pai.hafalan.doa.masjid'),
  (2, 4, 'mc', 'Saat masuk kamar mandi kita mendahulukan kaki…', 'Kanan|Kiri', 'b', 'Masuk kamar mandi dengan kaki kiri.', 'pai.hafalan.doa.wc'),
  (2, 5, 'tf', 'Makan sebaiknya memakai tangan kanan.', null, 'benar', 'Rasulullah ﷺ mengajarkan makan dengan tangan kanan.', 'pai.akidah.adab_harian'),
  (2, 6, 'mc', 'Doa "allāhummaftaḥ lī abwāba raḥmatik" dibaca ketika…', 'Masuk masjid|Keluar masjid|Bangun tidur', 'a', 'Ini doa masuk masjid.', 'pai.hafalan.doa.masjid'),
  (2, 7, 'mc', 'Sebelum makan kita membaca…', 'Bismillāh|Ghufrānaka', 'a', 'Makan dimulai dengan bismillah.', 'pai.hafalan.doa.makan'),
  (2, 8, 'tf', 'Kepada orang tua kita boleh berkata "ah".', null, 'salah', 'Allah melarang berkata "ah" kepada orang tua.', 'pai.tematik.birrul_walidain'),
  (2, 9, 'mc', 'Doa naik kendaraan diawali dengan…', 'Subḥānal-ladzī sakhkhara lanā hādzā|Ghufrānaka', 'a', 'Ini awal doa naik kendaraan.', 'pai.hafalan.doa.kendaraan'),
  (2, 10, 'mc', 'Saat masuk rumah kita mengucapkan…', 'Salam|Tidak berkata apa-apa', 'a', 'Masuk rumah dengan basmalah dan salam.', 'pai.hafalan.doa.rumah'),
  (3, 1, 'mc', 'Manusia pertama yang diciptakan Allah adalah…', 'Nabi Adam|Nabi Nuh|Nabi Ibrahim', 'a', 'Nabi Adam adalah manusia pertama.', 'pai.sejarah.kisah_nabi'),
  (3, 2, 'mc', 'Nabi yang membuat kapal besar atas perintah Allah adalah…', 'Nabi Musa|Nabi Nuh|Nabi Isa', 'b', 'Nabi Nuh membuat kapal besar.', 'pai.sejarah.ulul_azmi'),
  (3, 3, 'mc', 'Ada berapa nabi ulul azmi?', '3|5|25', 'b', 'Ulul azmi: Nuh, Ibrahim, Musa, Isa, Muhammad ﷺ.', 'pai.sejarah.ulul_azmi'),
  (3, 4, 'mc', 'Nabi Muhammad ﷺ lahir di kota…', 'Madinah|Makkah|Thaif', 'b', 'Rasulullah ﷺ lahir di Makkah.', 'pai.sejarah.sirah'),
  (3, 5, 'mc', 'Ibu Nabi Muhammad ﷺ bernama…', 'Aminah|Khadijah|Fatimah', 'a', 'Ibunda Rasulullah ﷺ adalah Aminah.', 'pai.sejarah.sirah'),
  (3, 6, 'mc', 'Dalam peristiwa Isra Mi''raj, Nabi ﷺ menerima perintah…', 'Shalat lima waktu|Puasa|Zakat', 'a', 'Perintah shalat diterima saat Mi''raj.', 'pai.tematik.isra_miraj'),
  (3, 7, 'mc', 'Al-Qur''an pertama kali turun di bulan…', 'Syawal|Ramadhan|Muharram', 'b', 'Al-Qur''an turun di bulan Ramadhan.', 'pai.tematik.nuzulul_quran'),
  (3, 8, 'mc', 'Surat Al-Fil menceritakan pasukan yang menunggang…', 'Unta|Gajah|Kuda', 'b', 'Al-Fil berarti gajah.', 'pai.tematik.asbabun_nuzul'),
  (3, 9, 'tf', 'Nabi Musa termasuk nabi ulul azmi.', null, 'benar', 'Nabi Musa salah satu ulul azmi.', 'pai.sejarah.ulul_azmi'),
  (3, 10, 'mc', 'Kitab yang diturunkan kepada Nabi Muhammad ﷺ adalah…', 'Taurat|Injil|Al-Qur''an', 'c', 'Al-Qur''an diturunkan kepada Nabi Muhammad ﷺ.', 'pai.tematik.nuzulul_quran'),
  (4, 1, 'mc', 'Sebelum shalat kita harus…', 'Berwudhu|Makan|Tidur', 'a', 'Wudhu adalah syarat sah shalat.', 'pai.fiqh.ibadah.thaharah'),
  (4, 2, 'tf', 'Membasuh muka termasuk gerakan wudhu.', null, 'benar', 'Membasuh muka adalah bagian wudhu.', 'pai.fiqh.ibadah.thaharah'),
  (4, 3, 'mc', 'Shalat wajib dalam sehari ada…', '3|5|7', 'b', 'Subuh, Zuhur, Asar, Maghrib, Isya.', 'pai.fiqh.ibadah.shalat'),
  (4, 4, 'mc', 'Shalat wajib yang dikerjakan sebelum matahari terbit adalah…', 'Subuh|Zuhur|Isya', 'a', 'Subuh dikerjakan sebelum matahari terbit.', 'pai.fiqh.ibadah.shalat'),
  (4, 5, 'mc', 'Shalat Maghrib terdiri dari berapa rakaat?', '2|3|4', 'b', 'Maghrib tiga rakaat.', 'pai.fiqh.ibadah.shalat'),
  (4, 6, 'mc', 'Surat yang dibaca di setiap rakaat shalat adalah…', 'Al-Fatihah|An-Nas|Al-Ikhlas', 'a', 'Al-Fatihah dibaca di setiap rakaat.', 'pai.fiqh.ibadah.shalat'),
  (4, 7, 'mc', 'Bulan puasa dalam kalender hijriyah adalah…', 'Ramadhan|Rajab|Syawal', 'a', 'Puasa wajib di bulan Ramadhan.', 'pai.sejarah.bulan_hijriyah'),
  (4, 8, 'mc', 'Bulan pertama dalam kalender hijriyah adalah…', 'Muharram|Ramadhan|Dzulhijjah', 'a', 'Tahun hijriyah dimulai bulan Muharram.', 'pai.sejarah.bulan_hijriyah'),
  (4, 9, 'tf', 'Shalat dimulai dengan takbiratul ihram (Allāhu akbar).', null, 'benar', 'Shalat dibuka dengan takbiratul ihram.', 'pai.fiqh.ibadah.shalat'),
  (4, 10, 'mc', 'Hari raya setelah bulan Ramadhan disebut…', 'Idul Fitri|Idul Adha', 'a', 'Idul Fitri jatuh pada 1 Syawal.', 'pai.sejarah.bulan_hijriyah'),
  (11, 1, 'mc', 'Dua kalimat syahadat terdiri dari…', 'Syahadat tauhid dan syahadat rasul|Takbir dan tahmid|Tasbih dan istighfar', 'a', 'Bersaksi tiada tuhan selain Allah dan Muhammad utusan Allah.', 'pai.akidah.rukun_islam'),
  (11, 2, 'mc', 'Jumlah rukun iman ada…', '5|6|7', 'b', 'Rukun iman ada enam.', 'pai.akidah.rukun_iman'),
  (11, 3, 'mc', 'Rukun iman yang kelima adalah iman kepada…', 'Hari akhir|Qada dan qadar|Kitab-kitab Allah', 'a', 'Urutan: Allah, malaikat, kitab, rasul, hari akhir, qada & qadar.', 'pai.akidah.rukun_iman'),
  (11, 4, 'mc', 'Kitab Zabur diturunkan kepada…', 'Nabi Dawud|Nabi Musa|Nabi Isa', 'a', 'Zabur diturunkan kepada Nabi Dawud.', 'pai.akidah.nabi_malaikat'),
  (11, 5, 'mc', 'Malaikat yang bertugas meniup sangkakala adalah…', 'Israfil|Mikail|Malik', 'a', 'Israfil meniup sangkakala.', 'pai.akidah.nabi_malaikat'),
  (11, 6, 'mc', 'Sifat wajib rasul "amanah" artinya…', 'Dapat dipercaya|Cerdas|Menyampaikan', 'a', 'Amanah = dapat dipercaya.', 'pai.akidah.sifat_rasul'),
  (11, 7, 'mc', 'Sifat wajib rasul "fathanah" artinya…', 'Cerdas|Menyampaikan|Jujur', 'a', 'Fathanah = cerdas.', 'pai.akidah.sifat_rasul'),
  (11, 8, 'mc', 'Asmaul husna "Ar-Rahman" berarti…', 'Maha Pengasih|Maha Mengetahui|Maha Kuasa', 'a', 'Ar-Rahman = Maha Pengasih.', 'pai.akidah.asmaul_husna'),
  (11, 9, 'mc', 'Meyakini bahwa Allah Maha Esa disebut…', 'Tauhid|Syirik|Nifaq', 'a', 'Tauhid = mengesakan Allah.', 'pai.akidah.sifat_allah'),
  (11, 10, 'tf', 'Beriman kepada qada dan qadar termasuk rukun iman.', null, 'benar', 'Qada dan qadar adalah rukun iman keenam.', 'pai.akidah.rukun_iman'),
  (12, 1, 'mc', 'Bersuci dengan debu sebagai pengganti wudhu disebut…', 'Tayamum|Istinja''|Mandi wajib', 'a', 'Tayamum menggantikan wudhu saat tidak ada air atau uzur.', 'pai.fiqh.ibadah.thaharah'),
  (12, 2, 'mc', 'Berikut yang membatalkan wudhu adalah…', 'Buang angin|Makan|Minum', 'a', 'Keluarnya sesuatu dari dua jalan membatalkan wudhu.', 'pai.fiqh.ibadah.thaharah'),
  (12, 3, 'mc', 'Jumlah rakaat shalat Isya adalah…', '2|3|4', 'c', 'Isya empat rakaat.', 'pai.fiqh.ibadah.shalat'),
  (12, 4, 'mc', 'Sujud yang dilakukan karena lupa dalam shalat disebut…', 'Sujud sahwi|Sujud tilawah|Sujud syukur', 'a', 'Sahwi = lupa.', 'pai.fiqh.ibadah.shalat'),
  (12, 5, 'mc', 'Menggabungkan dua shalat dalam satu waktu disebut…', 'Jamak|Qashar|Qadha', 'a', 'Jamak = menggabungkan.', 'pai.fiqh.ibadah.shalat'),
  (12, 6, 'mc', 'Meringkas shalat empat rakaat menjadi dua disebut…', 'Qashar|Jamak', 'a', 'Qashar = meringkas.', 'pai.fiqh.ibadah.shalat'),
  (12, 7, 'mc', 'Kewajiban puasa Ramadhan disebut dalam surat…', 'Al-Baqarah|Ali ''Imran|An-Nisa''', 'a', 'QS. Al-Baqarah 183.', 'pai.fiqh.ibadah.puasa'),
  (12, 8, 'tf', 'Makan dengan sengaja di siang hari Ramadhan membatalkan puasa.', null, 'benar', 'Makan-minum sengaja membatalkan puasa.', 'pai.fiqh.ibadah.puasa'),
  (12, 9, 'mc', 'Mengganti puasa yang ditinggalkan di hari lain disebut…', 'Qadha|Fidyah|Kafarat', 'a', 'Qadha = mengganti di hari lain.', 'pai.fiqh.ibadah.puasa'),
  (12, 10, 'tf', 'Takbiratul ihram termasuk rukun shalat.', null, 'benar', 'Takbiratul ihram adalah rukun shalat.', 'pai.fiqh.ibadah.shalat'),
  (13, 1, 'mc', 'Zakat yang dikeluarkan menjelang Idul Fitri adalah…', 'Zakat fitrah|Zakat mal', 'a', 'Zakat fitrah ditunaikan sebelum shalat Id.', 'pai.fiqh.ibadah.zakat'),
  (13, 2, 'mc', 'Batas minimal harta yang wajib dizakati disebut…', 'Nishab|Haul|Mustahik', 'a', 'Nishab = batas minimal.', 'pai.fiqh.ibadah.zakat'),
  (13, 3, 'mc', 'Masa kepemilikan harta selama satu tahun hijriyah disebut…', 'Haul|Nishab', 'a', 'Haul = genap setahun.', 'pai.fiqh.ibadah.zakat'),
  (13, 4, 'mc', 'Kadar zakat emas dan perak adalah…', '2,5%|5%|10%', 'a', 'Zakat emas & perak 2,5%.', 'pai.fiqh.ibadah.zakat'),
  (13, 5, 'mc', 'Wukuf di Arafah termasuk rukun…', 'Haji|Umrah', 'a', 'Wukuf hanya ada dalam haji.', 'pai.fiqh.ibadah.haji_umrah'),
  (13, 6, 'tf', 'Umrah dapat dilaksanakan di luar musim haji.', null, 'benar', 'Umrah bisa dikerjakan sepanjang tahun.', 'pai.fiqh.ibadah.haji_umrah'),
  (13, 7, 'mc', 'Penyembelihan hewan qurban dilakukan pada…', 'Idul Adha dan hari tasyrik|Idul Fitri', 'a', '10–13 Dzulhijjah.', 'pai.fiqh.ibadah.qurban_aqiqah'),
  (13, 8, 'mc', 'Aqiqah dilaksanakan sebagai syukur atas…', 'Kelahiran anak|Pernikahan', 'a', 'Aqiqah untuk kelahiran anak.', 'pai.fiqh.ibadah.qurban_aqiqah'),
  (13, 9, 'mc', 'Orang yang berhak menerima zakat disebut…', 'Mustahik|Muzakki', 'a', 'Muzakki = pemberi, mustahik = penerima.', 'pai.fiqh.ibadah.zakat'),
  (13, 10, 'mc', 'Golongan penerima zakat ada…', '8|5|10', 'a', 'QS. At-Taubah 60 menyebut delapan golongan.', 'pai.fiqh.ibadah.zakat'),
  (14, 1, 'mc', 'Hukum asal muamalah adalah…', 'Boleh, kecuali ada dalil yang melarang|Haram, kecuali ada dalil yang membolehkan', 'a', 'Kaidah: asal muamalah adalah boleh.', 'pai.fiqh.muamalah.jual_beli'),
  (14, 2, 'mc', 'Tambahan yang disyaratkan atas pinjaman uang disebut…', 'Riba|Hibah|Wakaf', 'a', 'Tambahan bersyarat atas utang adalah riba.', 'pai.fiqh.muamalah.jual_beli'),
  (14, 3, 'mc', 'Transaksi yang mengandung ketidakjelasan berlebihan disebut…', 'Gharar|Ijarah', 'a', 'Gharar = ketidakjelasan.', 'pai.fiqh.muamalah.jual_beli'),
  (14, 4, 'mc', 'Akad sewa-menyewa disebut…', 'Ijarah|Syirkah|Qardh', 'a', 'Ijarah = sewa.', 'pai.fiqh.muamalah.sewa'),
  (14, 5, 'tf', 'Al-Qur''an menganjurkan utang piutang dicatat.', null, 'benar', 'QS. Al-Baqarah 282.', 'pai.fiqh.muamalah.utang'),
  (14, 6, 'mc', 'Kerja sama: satu pihak memberi modal, pihak lain mengelola, disebut…', 'Mudharabah|Ijarah', 'a', 'Mudharabah = bagi hasil modal-pengelola.', 'pai.fiqh.muamalah.syirkah'),
  (14, 7, 'mc', 'Harta yang pokoknya ditahan dan manfaatnya untuk kebaikan disebut…', 'Wakaf|Infak|Hadiah', 'a', 'Wakaf: pokok tetap, manfaat mengalir.', 'pai.fiqh.muamalah.ziswaf'),
  (14, 8, 'tf', 'Jual beli sah bila kedua pihak saling rela.', null, 'benar', 'Suka sama suka adalah syarat jual beli.', 'pai.fiqh.muamalah.jual_beli'),
  (14, 9, 'mc', 'Kebaikan sukarela yang tidak terbatas pada harta disebut…', 'Sedekah|Zakat', 'a', 'Sedekah bisa berupa harta maupun kebaikan lain.', 'pai.fiqh.muamalah.ziswaf'),
  (14, 10, 'tf', 'Menunda membayar utang padahal mampu adalah perbuatan zalim.', null, 'benar', 'HR. Al-Bukhari & Muslim.', 'pai.fiqh.muamalah.utang'),
  (15, 1, 'mc', 'Ayat yang pertama turun adalah awal surat…', 'Al-''Alaq|Al-Fatihah|Al-Baqarah', 'a', 'Iqra'' — QS. Al-''Alaq 1–5.', 'pai.tematik.nuzulul_quran'),
  (15, 2, 'mc', 'Malam diturunkannya Al-Qur''an disebut…', 'Lailatul Qadar|Nisfu Sya''ban', 'a', 'QS. Al-Qadr 1.', 'pai.tematik.nuzulul_quran'),
  (15, 3, 'mc', 'Ilmu tentang sebab turunnya ayat disebut…', 'Asbabun nuzul|Nasikh mansukh', 'a', 'Asbab = sebab, nuzul = turun.', 'pai.tematik.asbabun_nuzul'),
  (15, 4, 'mc', 'Kewajiban puasa dijelaskan dalam QS. Al-Baqarah ayat…', '183|255|286', 'a', 'Al-Baqarah 183.', 'pai.tematik.wajib_puasa'),
  (15, 5, 'mc', 'QS. Al-Isra'' ayat 23 melarang berkata "ah" kepada…', 'Orang tua|Guru|Tetangga', 'a', 'Larangan menyakiti orang tua walau dengan kata "ah".', 'pai.tematik.birrul_walidain'),
  (15, 6, 'mc', 'Isra adalah perjalanan Nabi ﷺ dari Masjidil Haram ke…', 'Masjidil Aqsa|Masjid Nabawi|Masjid Quba', 'a', 'QS. Al-Isra'' 1.', 'pai.tematik.isra_miraj'),
  (15, 7, 'mc', 'Khalifah pertama setelah Rasulullah ﷺ wafat adalah…', 'Abu Bakar|Umar bin Khattab|Utsman bin Affan|Ali bin Abi Thalib', 'a', 'Abu Bakar Ash-Shiddiq.', 'pai.sejarah.khulafaur_rasyidin'),
  (15, 8, 'mc', 'Hijrah Nabi ﷺ adalah perpindahan dari Makkah ke…', 'Madinah|Thaif', 'a', 'Hijrah ke Yatsrib (Madinah).', 'pai.sejarah.sirah'),
  (15, 9, 'tf', 'Zakat sering disebut bersamaan dengan shalat di dalam Al-Qur''an.', null, 'benar', 'Mis. "dirikanlah shalat dan tunaikanlah zakat".', 'pai.tematik.wajib_zakat'),
  (15, 10, 'mc', 'Penyeragaman mushaf (mushaf Utsmani) dilakukan pada masa khalifah…', 'Utsman bin Affan|Ali bin Abi Thalib', 'a', 'Pada masa Utsman bin Affan.', 'pai.sejarah.khulafaur_rasyidin');

-- Silabus dewasa (21–26): soal yang topiknya diajarkan di kelas itu dipakai ulang dari bank soal 11–15
insert into _qb (num, ord, kind, prompt, opts, ans, expl, topic)
select x.num, row_number() over (partition by x.num order by b.num, b.ord), b.kind, b.prompt, b.opts, b.ans, b.expl, b.topic
  from (values (21, 11, '{1,2,3,4,5,9,10}'::int[]), (21, 12, '{2}'),
               (22, 12, '{1,3,7,8,9,10}'), (22, 13, '{1,9,10}'),
               (23, 11, '{8}'), (23, 14, '{1,3,8}'), (23, 15, '{5}'),
               (24, 14, '{2,4}'), (24, 15, '{4,5,6,9}'),
               (25, 14, '{2,5,6,7,9,10}'), (26, 15, '{1,2,3,10}')) as x(num, src, ords)
  join _qb b on b.num = x.src and b.ord = any (x.ords);
update _qb set topic = 'pai.tematik.kodifikasi' where num = 26 and topic = 'pai.sejarah.khulafaur_rasyidin';
update _qb set topic = 'pai.fiqh.muamalah.halal_haram' where num = 23 and prompt like 'Hukum asal muamalah%';
update _qb set topic = 'pai.fiqh.muamalah.utang' where num = 25 and prompt like 'Tambahan yang disyaratkan%';

insert into public.modules (level_id, title, sort_order, status)
select l.id, 'Kuis pemahaman', 90, 'draft'
  from public.levels l join public.programs pr on pr.id = l.program_id and pr.slug = 'pai'
 where l.number in (select distinct num from _qb)
   and not exists (select 1 from public.modules m where m.level_id = l.id and m.title = 'Kuis pemahaman');

insert into public.quizzes (level_id, title, pass_pct)
select l.id, 'Kuis pemahaman — ' || l.title, case when l.number >= 21 then 80 else 70 end
  from public.levels l join public.programs pr on pr.id = l.program_id and pr.slug = 'pai'
 where l.number in (select distinct num from _qb)
   and not exists (select 1 from public.quizzes q where q.level_id = l.id and q.title like 'Kuis pemahaman%');

insert into public.quiz_questions (quiz_id, kind, prompt, options, answer, explanation, sort_order)
select q.id, case when b.kind = 'tf' then 'true_false' else 'multiple_choice' end, b.prompt,
       case when b.kind = 'tf' then '[{"id":"benar","text":"Benar"},{"id":"salah","text":"Salah"}]'::jsonb
            else (select jsonb_agg(jsonb_build_object('id', chr(96 + o.n::int), 'text', o.t) order by o.n)
                    from unnest(string_to_array(b.opts, '|')) with ordinality o(t, n)) end,
       to_jsonb(b.ans), b.expl, b.ord
  from _qb b
  join public.programs pr on pr.slug = 'pai'
  join public.levels l on l.program_id = pr.id and l.number = b.num
  join public.quizzes q on q.level_id = l.id and q.title like 'Kuis pemahaman%'
 where not exists (select 1 from public.quiz_questions x where x.quiz_id = q.id);

insert into public.lessons (module_id, title, kind, label, quiz_id, est_minutes, is_required, sort_order, status)
select m.id, 'Kuis pemahaman', 'quiz', 'general_education', q.id, 5, true, 1, 'draft'
  from public.levels l join public.programs pr on pr.id = l.program_id and pr.slug = 'pai'
  join public.modules m on m.level_id = l.id and m.title = 'Kuis pemahaman'
  join public.quizzes q on q.level_id = l.id and q.title like 'Kuis pemahaman%'
 where not exists (select 1 from public.lessons x where x.quiz_id = q.id);

insert into public.lesson_topics (lesson_id, topic_id)
select distinct ls.id, t.id
  from _qb b
  join public.programs pr on pr.slug = 'pai'
  join public.levels l on l.program_id = pr.id and l.number = b.num
  join public.quizzes q on q.level_id = l.id and q.title like 'Kuis pemahaman%'
  join public.lessons ls on ls.quiz_id = q.id
  join public.syllabus_topics t on t.code = b.topic
on conflict do nothing;

drop table _qb;

-- =============================================================================
-- Privat 1-1 per kelas silabus dewasa (21–26): jumlah sesi = jumlah pertemuan kelas,
-- harga = pricing.private_per_session × pertemuan. Paket umum lama dihentikan sekali saja.
-- =============================================================================
update public.products set active = false
 where kind = 'private_credits' and level_id is null
   and name in ('Privat 4 sesi', 'Privat 8 sesi', 'Privat 12 sesi', 'Privat Anak 1-1 · 8 sesi', 'Privat Keluarga · 8 sesi', 'Privat Instansi · 12 sesi')
   and not exists (select 1 from public.products x where x.kind = 'private_credits' and x.level_id is not null);

insert into public.products (kind, name, description, credits, validity_days, price_idr, audience, max_participants, session_minutes, segment, program_id, level_id)
select 'private_credits', 'Privat ' || l.title, 'Materi sama dengan kelas kelompok, berdua dengan pengajar.',
       l.session_count, l.session_count * 7 + 45, l.session_count * (public.setting('pricing.private_per_session'))::bigint,
       'individual', 1, 60, 'adult', pr.id, l.id
  from public.levels l join public.programs pr on pr.id = l.program_id and pr.slug in ('tahsin', 'pai')
 where l.number between 21 and 26
   and not exists (select 1 from public.products x where x.kind = 'private_credits' and x.level_id = l.id);
