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
  ('00000000-0000-4000-8000-000000000001', 'tahsin', 'Tahsin Al-Qur''an', 'Membaca dari dasar, tahsin, dan tajwid untuk remaja & dewasa.', 'published', 1)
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

