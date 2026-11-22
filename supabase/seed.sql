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
  ('00000000-0000-4000-8000-000000000001', 'tahsin', 'Tahsin Al-Qur''an', 'Belajar membaca Al-Qur''an dengan benar: dari mengenal huruf hingga tajwid, untuk anak & dewasa.', 'published', 1)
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
where not exists (select 1 from public.placement_passages);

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
 where placement_passages.tier = v.tier and placement_passages.translit is null;

-- =============================================================================
-- Program siap jalan (2026-11): Tahsin Al-Qur'an & Pendidikan Agama Islam,
-- masing-masing kurikulum standar untuk Anak 3–6 th dan Dewasa 18+.
-- Level 0–4 Tahsin = kelas khusus berjenjang (track 'special').
-- =============================================================================
insert into public.programs (id, slug, title, summary, status, sort_order) values
  ('00000000-0000-4000-8000-000000000002', 'pai', 'Pendidikan Agama Islam', 'Akidah, ibadah, akhlak, doa harian, dan kisah teladan — disesuaikan usia anak & dewasa.', 'published', 2)
on conflict (slug) do nothing;

insert into public.levels (program_id, number, title, focus, typical_learner, duration_weeks, session_count, track, segment, status) values
  ('00000000-0000-4000-8000-000000000001', 10, 'Tahsin Anak', 'Mengenal huruf hijaiyah lewat lagu, gambar & permainan', 'Anak 3–6 tahun, didampingi orang tua', 8, 8, 'standard', 'child', 'published'),
  ('00000000-0000-4000-8000-000000000001', 11, 'Tahsin Dewasa', 'Makhraj, harakat, bacaan bersambung, tajwid dasar', 'Dewasa 18+ dari pemula hingga lancar', 8, 8, 'standard', 'adult', 'published'),
  ('00000000-0000-4000-8000-000000000002', 1, 'PAI Anak', 'Rukun Islam & iman, doa harian, adab, kisah nabi', 'Anak 3–6 tahun, didampingi orang tua', 8, 8, 'standard', 'child', 'published'),
  ('00000000-0000-4000-8000-000000000002', 2, 'PAI Dewasa', 'Akidah, fikih ibadah, akhlak & muamalah sehari-hari', 'Dewasa 18+', 8, 8, 'standard', 'adult', 'published')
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
    ('00000000-0000-4000-8000-000000000001', 11, 8, 'Evaluasi & rencana lanjut', 'Bacaan akhir, umpan balik, dan rekomendasi kelas berikutnya.'),
    ('00000000-0000-4000-8000-000000000002', 1, 1, 'Allah Maha Pencipta', 'Mengenal Allah lewat ciptaan-Nya: langit, bumi, hewan, dan diri kita.'),
    ('00000000-0000-4000-8000-000000000002', 1, 2, 'Rukun Islam', 'Lima rukun Islam dengan lagu dan gerakan.'),
    ('00000000-0000-4000-8000-000000000002', 1, 3, 'Rukun Iman', 'Enam rukun iman dengan cerita sederhana.'),
    ('00000000-0000-4000-8000-000000000002', 1, 4, 'Doa sebelum & sesudah makan', 'Menghafal doa makan dan adab makan.'),
    ('00000000-0000-4000-8000-000000000002', 1, 5, 'Doa sebelum & bangun tidur', 'Menghafal doa tidur dan adab sebelum tidur.'),
    ('00000000-0000-4000-8000-000000000002', 1, 6, 'Wudhu untuk anak', 'Urutan wudhu dengan praktik dan lagu.'),
    ('00000000-0000-4000-8000-000000000002', 1, 7, 'Kisah Nabi Muhammad ﷺ kecil', 'Kisah teladan masa kecil Rasulullah ﷺ.'),
    ('00000000-0000-4000-8000-000000000002', 1, 8, 'Adab kepada orang tua', 'Berbakti, berkata baik, dan berterima kasih; apresiasi akhir.'),
    ('00000000-0000-4000-8000-000000000002', 2, 1, 'Makna syahadat', 'Konsekuensi dua kalimat syahadat dalam kehidupan.'),
    ('00000000-0000-4000-8000-000000000002', 2, 2, 'Thaharah', 'Najis, wudhu, mandi wajib, dan tayamum.'),
    ('00000000-0000-4000-8000-000000000002', 2, 3, 'Shalat yang benar', 'Syarat, rukun, dan pembatal shalat.'),
    ('00000000-0000-4000-8000-000000000002', 2, 4, 'Puasa & zakat', 'Ketentuan dasar puasa Ramadhan dan zakat.'),
    ('00000000-0000-4000-8000-000000000002', 2, 5, 'Akhlak kepada Allah & sesama', 'Ikhlas, sabar, syukur; adab bertetangga.'),
    ('00000000-0000-4000-8000-000000000002', 2, 6, 'Muamalah sehari-hari', 'Jual beli, utang piutang, dan menjauhi riba.'),
    ('00000000-0000-4000-8000-000000000002', 2, 7, 'Keluarga sakinah', 'Hak dan kewajiban dalam keluarga.'),
    ('00000000-0000-4000-8000-000000000002', 2, 8, 'Rangkuman & tanya jawab', 'Refleksi, tanya jawab, dan rencana belajar lanjutan.')
  ) as x(program_id, number, seq, title, summary) on x.program_id = l.program_id and x.number = l.number
on conflict (level_id, seq) do nothing;

-- Paket privat dinamis (contoh harga; ubah di Admin → Katalog → Harga)
insert into public.products (kind, name, description, credits, validity_days, price_idr, audience, max_participants, session_minutes, segment)
select * from (values
  ('private_credits'::public.product_kind, 'Privat Anak 1-1 · 8 sesi', 'Sesi 30 menit untuk anak 3–6 tahun, didampingi orang tua.', 8, 75, 640000::bigint, 'individual', 1, 30, 'child'::public.segment),
  ('private_credits'::public.product_kind, 'Privat Keluarga · 8 sesi', 'Hingga 4 anggota keluarga belajar bersama dalam satu sesi.', 8, 90, 1200000::bigint, 'family', 4, 60, null::public.segment),
  ('private_credits'::public.product_kind, 'Privat Instansi · 12 sesi', 'Untuk kantor/komunitas hingga 20 peserta. Jadwal & tagihan diatur admin.', 12, 120, 6000000::bigint, 'corporate', 20, 90, 'adult'::public.segment)
) v(kind, name, description, credits, validity_days, price_idr, audience, max_participants, session_minutes, segment)
where not exists (select 1 from public.products p where p.name = v.name);

