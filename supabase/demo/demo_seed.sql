-- =============================================================================
-- DEMO SEED (production simulasi) — idempoten, hanya menyentuh akun *@nahwa.test
-- dan baris ber-ID tetap (prefix d0/dc/dd/de). Jalankan sebagai postgres
-- (Supabase SQL editor / MCP execute_sql). Prasyarat: akun demo dasar sudah ada
-- (peserta@, pesertaakhwat@, remaja@, ustadz@, ustadzah@, musyrif@, dewan@ nahwa.test).
--
-- Isi:
--  * 14 akun murid demo (password = sama dengan peserta@nahwa.test)
--  * libur nasional, modul & materi terbit (L0–L2), rencana 8 sesi untuk semua level
--  * 5 kelas kelompok: berjalan, terkonfirmasi (penuh + daftar tunggu), dibuka (kuota
--    belum terpenuhi), remaja dibuka, draf — lengkap dengan sesi, presensi, tugas, pengumuman
-- Tanggal relatif terhadap hari dijalankan.
-- =============================================================================
begin;
select set_config('nhw.lesson_review', 'on', true);

-- ---------------------------------------------------------------------------
-- Akun murid demo
-- ---------------------------------------------------------------------------
with src as (select encrypted_password pw from auth.users where email = 'peserta@nahwa.test'),
d(n, email, full_name, grp) as (values
  (1,  'bilal@nahwa.test',   'Bilal Ramadhan',  'ikhwan'), (2,  'fajar@nahwa.test',  'Fajar Nugroho',  'ikhwan'),
  (3,  'hamzah@nahwa.test',  'Hamzah Pratama',  'ikhwan'), (4,  'irfan@nahwa.test',  'Irfan Maulana',  'ikhwan'),
  (5,  'yusuf@nahwa.test',   'Yusuf Hakim',     'ikhwan'), (6,  'zaid@nahwa.test',   'Zaid Firmansyah','ikhwan'),
  (7,  'umar@nahwa.test',    'Umar Saputra',    'ikhwan'), (8,  'rizki@nahwa.test',  'Rizki Akbar',    'ikhwan'),
  (9,  'nadia@nahwa.test',   'Nadia Putri',     'akhwat'), (10, 'salma@nahwa.test',  'Salma Azzahra',  'akhwat'),
  (11, 'hana@nahwa.test',    'Hana Lestari',    'akhwat'), (12, 'maryam@nahwa.test', 'Maryam Kusuma',  'akhwat'),
  (13, 'laila@nahwa.test',   'Laila Safitri',   'akhwat'), (14, 'zahra@nahwa.test',  'Zahra Amalia',   'akhwat')
)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change, email_change_token_new)
select '00000000-0000-0000-0000-000000000000', ('d0000000-0000-4000-8000-' || lpad(d.n::text, 12, '0'))::uuid,
       'authenticated', 'authenticated', d.email, src.pw, now(),
       '{"provider":"email","providers":["email"]}'::jsonb,
       jsonb_build_object('flow', 'adult', 'full_name', d.full_name, 'learning_group', d.grp,
                          'birth_ym', to_char(current_date - make_interval(years => 20 + d.n), 'YYYY-MM')),
       now(), now(), '', '', '', ''
  from d, src
 where not exists (select 1 from auth.users u where u.email = d.email);

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select u.id::text, u.id, jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), 'email', now(), now(), now()
  from auth.users u
 where u.id::text like 'd0000000-0000-4000-8000-%'
   and not exists (select 1 from auth.identities i where i.user_id = u.id);

-- ---------------------------------------------------------------------------
-- Libur nasional (contoh)
-- ---------------------------------------------------------------------------
insert into public.holidays (day, name) values
  ('2026-12-24', 'Cuti bersama Natal'), ('2026-12-25', 'Hari Raya Natal'),
  ('2027-01-01', 'Tahun Baru Masehi'), ('2027-02-06', 'Tahun Baru Imlek')
on conflict (day) do nothing;

-- ---------------------------------------------------------------------------
-- Modul & materi terbit (L0–L2), sudah melalui review musyrif + Dewan Pembina
-- ---------------------------------------------------------------------------
insert into public.modules (id, level_id, title, sort_order, status)
select m.id::uuid, l.id, m.title, m.ord, 'published'
  from (values
    ('dd000000-0000-4000-8000-000000000001', 0, 'Mengenal huruf hijaiyah', 1),
    ('dd000000-0000-4000-8000-000000000002', 0, 'Harakat & sambung huruf', 2),
    ('dd000000-0000-4000-8000-000000000003', 1, 'Membaca bersambung', 1),
    ('dd000000-0000-4000-8000-000000000004', 1, 'Panjang-pendek dasar', 2),
    ('dd000000-0000-4000-8000-000000000005', 2, 'Hukum nun & mim sukun', 1),
    ('dd000000-0000-4000-8000-000000000006', 2, 'Mad & qalqalah', 2)
  ) as m(id, lvl, title, ord)
  join public.levels l on l.number = m.lvl and l.program_id = '00000000-0000-4000-8000-000000000001'
on conflict (id) do nothing;

insert into public.lessons (id, module_id, title, kind, label, body_md, est_minutes, sort_order, status,
                            submitted_by, musyrif_reviewed_by, musyrif_reviewed_at, board_approved_by, board_approved_at)
select x.id::uuid, x.mod::uuid, x.title, 'reading', 'general_education', x.body, x.mins, x.ord, 'published',
       (select id from public.profiles where email = 'ustadz@nahwa.test'),
       (select id from public.profiles where email = 'musyrif@nahwa.test'), now(),
       (select id from public.profiles where email = 'dewan@nahwa.test'), now()
  from (values
    ('de000000-0000-4000-8000-000000000001', 'dd000000-0000-4000-8000-000000000001', 'Huruf alif sampai kha', 6, 1,
     'Kenali bentuk 7 huruf pertama. Perhatikan titik: ba (satu di bawah), ta (dua di atas), tsa (tiga di atas).'),
    ('de000000-0000-4000-8000-000000000002', 'dd000000-0000-4000-8000-000000000001', 'Huruf dal sampai ghain', 7, 2,
     'Lanjutkan 12 huruf berikutnya. Latih membedakan pasangan yang mirip: dal–dzal, ra–zai, sin–syin, shad–dhad.'),
    ('de000000-0000-4000-8000-000000000003', 'dd000000-0000-4000-8000-000000000002', 'Fathah, kasrah, dhammah', 6, 1,
     'Fathah dibaca "a", kasrah "i", dhammah "u". Ucapkan pendek, satu ketukan.'),
    ('de000000-0000-4000-8000-000000000004', 'dd000000-0000-4000-8000-000000000002', 'Menyambung huruf dalam kata', 8, 2,
     'Bentuk huruf berubah saat disambung (awal, tengah, akhir). Latihan: kataba, jalasa, dzahaba.'),
    ('de000000-0000-4000-8000-000000000005', 'dd000000-0000-4000-8000-000000000003', 'Tanwin & sukun', 7, 1,
     'Tanwin = bunyi "n" di akhir (an, in, un). Sukun = huruf mati, dibaca menempel ke huruf sebelumnya.'),
    ('de000000-0000-4000-8000-000000000006', 'dd000000-0000-4000-8000-000000000003', 'Tasydid', 6, 2,
     'Huruf bertasydid dibaca dua kali: sekali mati, sekali hidup. Contoh: rabbi, ummi.'),
    ('de000000-0000-4000-8000-000000000007', 'dd000000-0000-4000-8000-000000000004', 'Mad thabi''i', 7, 1,
     'Panjang dua harakat bila alif setelah fathah, ya sukun setelah kasrah, wawu sukun setelah dhammah.'),
    ('de000000-0000-4000-8000-000000000008', 'dd000000-0000-4000-8000-000000000004', 'Latihan surat pendek', 10, 2,
     'Baca Al-Fatihah dan Al-Ikhlas perlahan; tandai bagian yang dipanjangkan.'),
    ('de000000-0000-4000-8000-000000000009', 'dd000000-0000-4000-8000-000000000005', 'Izhar & idgham', 8, 1,
     'Izhar: nun sukun/tanwin dibaca jelas di depan huruf tenggorokan. Idgham: dilebur ke huruf yarmalun.'),
    ('de000000-0000-4000-8000-000000000010', 'dd000000-0000-4000-8000-000000000005', 'Ikhfa & iqlab', 8, 2,
     'Ikhfa: samar dengan dengung di depan 15 huruf. Iqlab: nun sukun bertemu ba berubah jadi mim.'),
    ('de000000-0000-4000-8000-000000000011', 'dd000000-0000-4000-8000-000000000006', 'Mad wajib & jaiz', 8, 1,
     'Mad bertemu hamzah dalam satu kata (wajib, 4–5 harakat) atau beda kata (jaiz, 2–5 harakat).'),
    ('de000000-0000-4000-8000-000000000012', 'dd000000-0000-4000-8000-000000000006', 'Qalqalah', 6, 2,
     'Huruf qaf, tha, ba, jim, dal yang sukun dibaca memantul.')
  ) as x(id, mod, title, mins, ord, body)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Rencana 8 sesi untuk semua level (template; disalin ke kelas baru)
-- ---------------------------------------------------------------------------
insert into public.level_session_plans (level_id, seq, title, summary, objectives, body_md)
select l.id, p.seq, p.title, p.summary, p.obj, p.body
  from (values
    (0, 1, 'Orientasi & huruf alif–kha', 'Kenalan, target kelas, mulai 7 huruf pertama.', 'Mengenali bentuk & bunyi 7 huruf.', 'Pembukaan kelas, adab belajar Al-Qur''an, lalu talaqqi huruf alif sampai kha. Pengajar mencontohkan, peserta menirukan satu per satu.'),
    (0, 2, 'Huruf dal–ghain', 'Huruf-huruf yang mirip bentuknya.', 'Membedakan pasangan huruf mirip.', 'Latihan membedakan dal–dzal, ra–zai, sin–syin, shad–dhad, tha–zha, ain–ghain.'),
    (0, 3, 'Huruf fa–ya', 'Melengkapi 28 huruf hijaiyah.', 'Hafal urutan 28 huruf.', 'Talaqqi fa sampai ya, lalu membaca urutan lengkap bergantian.'),
    (0, 4, 'Harakat fathah, kasrah, dhammah', 'Bunyi pendek a–i–u.', 'Membaca huruf berharakat dengan tepat.', 'Drill ba-bi-bu, ta-ti-tu sampai ya-yi-yu. Perhatikan bentuk mulut.'),
    (0, 5, 'Tanwin', 'Bunyi an–in–un.', 'Membedakan harakat dan tanwin.', 'Latihan kata bertanwin di akhir kalimat.'),
    (0, 6, 'Sambung huruf', 'Bentuk huruf awal, tengah, akhir.', 'Membaca kata 3–4 huruf.', 'Membaca kata sambung sederhana: kataba, jalasa, dzahaba, nashara.'),
    (0, 7, 'Sukun & tasydid dasar', 'Huruf mati dan huruf ganda.', 'Membaca kata bersukun/bertasydid.', 'Contoh: rabbi, ummi, qul, lam.'),
    (0, 8, 'Evaluasi akhir level', 'Setoran akhir & kesiapan naik level.', 'Lulus rubrik minimal skor 3.', 'Setoran membaca baris latihan; umpan balik per kompetensi.'),
    (1, 1, 'Orientasi & tes bacaan awal', 'Kenalan, target kelas, dan membaca singkat untuk memetakan kebutuhan.', 'Memetakan kemampuan awal.', 'Setiap peserta membaca 3 baris; pengajar mencatat fokus perbaikan masing-masing.'),
    (1, 2, 'Harakat & tanwin', 'Membaca fathah, kasrah, dhammah, dan tanwin dengan tepat.', 'Bunyi pendek stabil satu ketukan.', 'Drill cepat harakat, lalu membaca kata bertanwin.'),
    (1, 3, 'Sukun & tasydid', 'Huruf mati dan huruf bertasydid dalam kata bersambung.', 'Tasydid dibaca tegas dua kali.', 'Latihan kata: rabbil, iyyaka, ammā.'),
    (1, 4, 'Mad thabi''i', 'Panjang dua harakat: alif, wawu, ya'' sebagai huruf mad.', 'Konsisten 2 harakat.', 'Ketuk jari untuk menghitung harakat. Latihan pada Al-Fatihah.'),
    (1, 5, 'Bacaan bersambung', 'Melatih kelancaran membaca ayat pendek tanpa terputus.', 'Membaca 1 ayat tanpa terhenti.', 'Membaca bergiliran ayat-ayat pendek; fokus napas dan ritme.'),
    (1, 6, 'Lam jalalah & alif lam', 'Qamariyah–syamsiyah serta tebal-tipis lafaz Allah.', 'Membedakan al qamariyah/syamsiyah.', 'Contoh: al-qamar vs asy-syams; lafaz Allah tebal setelah fathah/dhammah.'),
    (1, 7, 'Latihan surat pendek', 'Praktik membaca surat-surat pendek dengan koreksi langsung.', 'Membaca 3 surat pendek lancar.', 'Al-Ikhlas, Al-Falaq, An-Nas — talaqqi lalu setoran langsung.'),
    (1, 8, 'Evaluasi akhir', 'Setoran akhir dan umpan balik kesiapan naik level.', 'Lulus rubrik level 1.', 'Setoran Al-Fatihah + 1 surat pilihan; penilaian rubrik.'),
    (2, 1, 'Orientasi tajwid', 'Mengapa tajwid penting & peta materi.', 'Memahami tujuan kelas.', 'Pengantar hukum bacaan; tes bacaan singkat.'),
    (2, 2, 'Izhar halqi', 'Nun sukun/tanwin bertemu huruf tenggorokan.', 'Membaca izhar dengan jelas.', 'Enam huruf halqi; latihan contoh di juz 30.'),
    (2, 3, 'Idgham', 'Bighunnah dan bilaghunnah.', 'Membedakan dua jenis idgham.', 'Huruf yanmu dan lam–ra; latihan dengung 2 harakat.'),
    (2, 4, 'Ikhfa & iqlab', 'Samar dengan dengung; nun menjadi mim.', 'Dengung ikhfa stabil.', 'Lima belas huruf ikhfa; latihan iqlab pada "min ba''di".'),
    (2, 5, 'Hukum mim sukun', 'Ikhfa syafawi, idgham mimi, izhar syafawi.', 'Menerapkan 3 hukum mim sukun.', 'Latihan pada surat Al-Fil dan Quraisy.'),
    (2, 6, 'Mad far''i', 'Mad wajib, jaiz, dan lazim.', 'Mengatur panjang mad sesuai hukum.', 'Hitungan harakat 4–6; contoh di Al-Baqarah awal.'),
    (2, 7, 'Qalqalah', 'Huruf memantul qaf, tha, ba, jim, dal.', 'Qalqalah sughra & kubra.', 'Latihan di surat Al-Falaq dan Al-Lahab.'),
    (2, 8, 'Ujian tajwid dasar', 'Setoran & ujian lisan hukum tajwid.', 'Lulus rubrik level 2.', 'Setoran 1 halaman; tanya jawab hukum bacaan.'),
    (3, 1, 'Peta makharij', 'Lima tempat keluarnya huruf.', 'Mengenal 5 makhraj utama.', 'Jauf, halq, lisan, syafatain, khaisyum.'),
    (3, 2, 'Huruf tenggorokan', 'Hamzah, ha, ain, kha, ghain.', 'Makhraj halq tepat.', 'Latihan dengan cermin dan rekaman.'),
    (3, 3, 'Huruf lidah (1)', 'Qaf, kaf, jim, syin, ya.', 'Membedakan qaf–kaf.', 'Drill pasangan minimal.'),
    (3, 4, 'Huruf lidah (2)', 'Dhad, lam, nun, ra, tha, dal, ta.', 'Dhad dan ra tepat.', 'Latihan kata pilihan.'),
    (3, 5, 'Huruf bibir & dengung', 'Fa, wawu, ba, mim; ghunnah.', 'Ghunnah 2 harakat.', 'Latihan dengung pada nun/mim bertasydid.'),
    (3, 6, 'Sifat berlawanan', 'Hams–jahr, syiddah–rakhawah, isti''la–istifal.', 'Mengenali sifat utama.', 'Contoh huruf per sifat.'),
    (3, 7, 'Tafkhim & tarqiq', 'Tebal-tipis huruf dan ra.', 'Ra tebal/tipis tepat.', 'Aturan ra; latihan ayat.'),
    (3, 8, 'Evaluasi makharij & sifat', 'Setoran detail dan umpan balik.', 'Lulus rubrik level 3.', 'Setoran 1 halaman; penilaian makhraj & sifat.'),
    (4, 1, 'Target tilawah & waqaf', 'Pengantar tanda waqaf.', 'Mengenal tanda waqaf mushaf.', 'Mim, la, jim, qala, shala, titik tiga.'),
    (4, 2, 'Waqaf & ibtida''', 'Berhenti dan memulai tanpa merusak makna.', 'Ibtida'' yang tepat.', 'Latihan ayat panjang.'),
    (4, 3, 'Tilawah juz 30 (1)', 'An-Naba'' – Abasa.', 'Lancar & bertajwid.', 'Talaqqi dan setoran bergiliran.'),
    (4, 4, 'Tilawah juz 30 (2)', 'At-Takwir – Al-Buruj.', 'Lancar & bertajwid.', 'Talaqqi dan setoran bergiliran.'),
    (4, 5, 'Bacaan gharib', 'Bacaan khusus riwayat Hafs.', 'Mengenal 5 bacaan gharib.', 'Imalah, isymam, tashil, naql, saktah.'),
    (4, 6, 'Murajaah terbimbing', 'Mengulang bagian sulit.', 'Kesalahan berulang turun.', 'Fokus catatan koreksi tiap peserta.'),
    (4, 7, 'Simulasi munaqasyah', 'Latihan ujian.', 'Siap ujian.', 'Simulasi tanya jawab dan setoran acak.'),
    (4, 8, 'Munaqasyah', 'Ujian akhir tilawah.', 'Lulus rubrik level 4.', 'Setoran acak 2 halaman; penilaian Dewan.')
  ) as p(lvl, seq, title, summary, obj, body)
  join public.levels l on l.number = p.lvl and l.program_id = '00000000-0000-4000-8000-000000000001'
on conflict (level_id, seq) do nothing;

-- Tautkan materi mandiri ke rencana sesi
insert into public.level_session_plan_lessons (plan_id, lesson_id, sort_order)
select lp.id, x.lesson::uuid, 1
  from (values
    (0, 1, 'de000000-0000-4000-8000-000000000001'), (0, 2, 'de000000-0000-4000-8000-000000000002'),
    (0, 4, 'de000000-0000-4000-8000-000000000003'), (0, 6, 'de000000-0000-4000-8000-000000000004'),
    (1, 2, 'de000000-0000-4000-8000-000000000005'), (1, 3, 'de000000-0000-4000-8000-000000000006'),
    (1, 4, 'de000000-0000-4000-8000-000000000007'), (1, 7, 'de000000-0000-4000-8000-000000000008'),
    (2, 2, 'de000000-0000-4000-8000-000000000009'), (2, 4, 'de000000-0000-4000-8000-000000000010'),
    (2, 6, 'de000000-0000-4000-8000-000000000011'), (2, 7, 'de000000-0000-4000-8000-000000000012')
  ) as x(lvl, seq, lesson)
  join public.levels l on l.number = x.lvl and l.program_id = '00000000-0000-4000-8000-000000000001'
  join public.level_session_plans lp on lp.level_id = l.id and lp.seq = x.seq
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Kelas kelompok demo
--   A  L1 Malam Ikhwan  — BERJALAN (mulai 18 hari lalu), 6 peserta, sesi lampau berpresensi
--   B  L0 Subuh Ikhwan  — TERKONFIRMASI, penuh 6/6 + 1 daftar tunggu, mulai H+5
--   C  L2 Sore Akhwat   — DIBUKA, 3 dari min 5 (teman sekelas belum tampil), mulai H+12
--   D  L1 Remaja Ikhwan — DIBUKA, segmen remaja, mulai H+9
--   E  L0 Malam Akhwat  — DRAF, mulai H+30 (tanggal rencana)
-- ---------------------------------------------------------------------------
create temp table demo_cls on commit drop as
select * from (values
  ('dc000000-0000-4000-8000-00000000000a'::uuid, 'Tahsin L1 — Malam Ikhwan A', 1, 'adult', 'ikhwan', 'ustadz@nahwa.test',   8, 5, 450000,
   '[{"weekday":2,"time":"19:30","minutes":90},{"weekday":4,"time":"19:30","minutes":90}]'::jsonb, current_date - 18, 'running'),
  ('dc000000-0000-4000-8000-00000000000b'::uuid, 'Pengenalan Huruf L0 — Subuh Ikhwan', 0, 'adult', 'ikhwan', 'musyrif@nahwa.test', 6, 5, 400000,
   '[{"weekday":1,"time":"05:30","minutes":60},{"weekday":3,"time":"05:30","minutes":60}]'::jsonb, current_date + 5, 'confirmed'),
  ('dc000000-0000-4000-8000-00000000000c'::uuid, 'Tajwid Dasar L2 — Sore Akhwat', 2, 'adult', 'akhwat', 'ustadzah@nahwa.test', 8, 5, 500000,
   '[{"weekday":2,"time":"16:00","minutes":90},{"weekday":4,"time":"16:00","minutes":90}]'::jsonb, current_date + 12, 'open'),
  ('dc000000-0000-4000-8000-00000000000d'::uuid, 'Tahsin L1 — Remaja Ikhwan Sabtu', 1, 'minor', 'ikhwan', 'ustadz@nahwa.test', 8, 5, 400000,
   '[{"weekday":6,"time":"09:00","minutes":90}]'::jsonb, current_date + 9, 'open'),
  ('dc000000-0000-4000-8000-00000000000e'::uuid, 'Pengenalan Huruf L0 — Malam Akhwat', 0, 'adult', 'akhwat', 'ustadzah@nahwa.test', 8, 5, 400000,
   '[{"weekday":1,"time":"19:30","minutes":90},{"weekday":3,"time":"19:30","minutes":90}]'::jsonb, current_date + 30, 'draft')
) as t(id, title, lvl, segment, grp, teacher_email, capacity, min_quota, price, schedule, starts_on, status);

insert into public.products (id, kind, name, price_idr, level_id)
select ('dc100000' || substr(c.id::text, 9))::uuid, 'group_class', c.title, c.price, l.id
  from demo_cls c join public.levels l on l.number = c.lvl and l.program_id = '00000000-0000-4000-8000-000000000001'
on conflict (id) do nothing;

insert into public.classes (id, title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota,
                            status, schedule, starts_on, price_product_id, created_by, quota_deadline)
select c.id, c.title, l.id, 'group', c.segment::public.segment, c.grp::public.learning_group,
       (select id from public.profiles where email = c.teacher_email), c.capacity, c.min_quota,
       c.status::public.class_status, c.schedule, c.starts_on, ('dc100000' || substr(c.id::text, 9))::uuid,
       (select id from public.profiles where email = 'admin@nahwa.test'),
       case when c.status <> 'draft' then (c.starts_on - 3)::timestamptz end
  from demo_cls c join public.levels l on l.number = c.lvl and l.program_id = '00000000-0000-4000-8000-000000000001'
on conflict (id) do nothing;

update public.products p set class_id = c.id
  from demo_cls c where p.id = ('dc100000' || substr(c.id::text, 9))::uuid and p.class_id is null;

-- Sesi (semua kecuali draf) dari tanggal rencana; sesi lampau ditandai selesai
insert into public.sessions (class_id, teacher_id, start_at, end_at, seq, status, completed_at, notes)
select c.id, k.teacher_id, d.start_at, d.end_at, d.seq,
       case when d.end_at < now() then 'completed'::public.session_status else 'scheduled' end,
       case when d.end_at < now() then d.end_at end,
       case when d.end_at < now() then 'Alhamdulillah sesi lancar. Ulangi latihan sesi ini 10 menit per hari sebelum pertemuan berikutnya.' end
  from demo_cls c
  join public.classes k on k.id = c.id
  cross join lateral public.fn_plan_session_dates(k.schedule, k.starts_on, k.session_count, k.schedule_timezone) d
 where c.status <> 'draft'
   and not exists (select 1 from public.sessions s where s.class_id = c.id);

update public.classes k set ends_on = x.last_day
  from (select class_id, (max(start_at) at time zone 'Asia/Jakarta')::date last_day from public.sessions
         where class_id in (select id from demo_cls) group by class_id) x
 where k.id = x.class_id;

-- Link meeting untuk sesi mendatang (hanya keluar lewat rpc_get_join_url)
insert into public.session_meeting_links (session_id, join_url, passcode)
select s.id, 'https://zoom.us/j/0000000000?demo=' || s.seq, 'nahwa'
  from public.sessions s where s.class_id in (select id from demo_cls) and s.status = 'scheduled'
on conflict (session_id) do nothing;

-- Peserta
insert into public.class_members (class_id, user_id, status, enrolled_reason, enrolled_by)
select x.cls::uuid, p.id, 'active', 'Data demo', (select id from public.profiles where email = 'admin@nahwa.test')
  from (values
    ('dc000000-0000-4000-8000-00000000000a', 'peserta@nahwa.test'), ('dc000000-0000-4000-8000-00000000000a', 'bilal@nahwa.test'),
    ('dc000000-0000-4000-8000-00000000000a', 'fajar@nahwa.test'),   ('dc000000-0000-4000-8000-00000000000a', 'hamzah@nahwa.test'),
    ('dc000000-0000-4000-8000-00000000000a', 'irfan@nahwa.test'),   ('dc000000-0000-4000-8000-00000000000a', 'yusuf@nahwa.test'),
    ('dc000000-0000-4000-8000-00000000000b', 'zaid@nahwa.test'),    ('dc000000-0000-4000-8000-00000000000b', 'umar@nahwa.test'),
    ('dc000000-0000-4000-8000-00000000000b', 'rizki@nahwa.test'),   ('dc000000-0000-4000-8000-00000000000b', 'bilal@nahwa.test'),
    ('dc000000-0000-4000-8000-00000000000b', 'hamzah@nahwa.test'),  ('dc000000-0000-4000-8000-00000000000b', 'yusuf@nahwa.test'),
    ('dc000000-0000-4000-8000-00000000000c', 'pesertaakhwat@nahwa.test'), ('dc000000-0000-4000-8000-00000000000c', 'nadia@nahwa.test'),
    ('dc000000-0000-4000-8000-00000000000c', 'salma@nahwa.test'),
    ('dc000000-0000-4000-8000-00000000000d', 'remaja@nahwa.test')
  ) as x(cls, email)
  join public.profiles p on p.email = x.email
 where not exists (select 1 from public.class_members m where m.class_id = x.cls::uuid and m.user_id = p.id);

-- Daftar tunggu kelas B yang penuh
insert into public.waitlist_entries (class_id, user_id, status)
select 'dc000000-0000-4000-8000-00000000000b', p.id, 'waiting' from public.profiles p where p.email = 'peserta@nahwa.test'
on conflict (class_id, user_id) do nothing;

-- Presensi sesi lampau kelas A (variasi hadir/terlambat/izin/alpa)
insert into public.attendance (session_id, user_id, status, marked_by, marked_at)
select s.id, m.user_id,
       (case (abs(hashtext(s.id::text || m.user_id::text)) % 10)
          when 0 then 'absent' when 1 then 'late' when 2 then 'excused' else 'present' end)::public.attendance_status,
       s.teacher_id, s.end_at
  from public.sessions s
  join public.class_members m on m.class_id = s.class_id and m.status = 'active'
 where s.class_id = 'dc000000-0000-4000-8000-00000000000a' and s.status = 'completed'
on conflict (session_id, user_id) do nothing;

-- Tugas setoran kelas A
insert into public.assignments (class_id, session_id, title, instructions, due_at, created_by)
select s.class_id, s.id, 'Setoran sesi ' || s.seq || ': ' || coalesce(p.title, 'latihan'),
       'Rekam bacaan latihan sesi ini (maks. 5 menit). Bacalah perlahan dan jelas.',
       s.start_at + interval '3 days', s.teacher_id
  from public.sessions s
  left join public.class_session_plans p on p.class_id = s.class_id and p.seq = s.seq
 where s.class_id = 'dc000000-0000-4000-8000-00000000000a' and s.seq <= 5
   and not exists (select 1 from public.assignments a where a.session_id = s.id);

-- Pengumuman kelas
insert into public.announcements (class_id, author_id, title, body)
select x.cls::uuid, (select id from public.profiles where email = x.author), x.title, x.body
  from (values
    ('dc000000-0000-4000-8000-00000000000a', 'ustadz@nahwa.test', 'Selamat datang di pekan ketiga',
     'Pekan ini kita fokus bacaan bersambung. Jangan lupa setoran sesi sebelumnya sebelum tenggat.'),
    ('dc000000-0000-4000-8000-00000000000b', 'musyrif@nahwa.test', 'Kelas terkonfirmasi',
     'Alhamdulillah kuota terpenuhi. Siapkan mushaf dan hadir 5 menit sebelum mulai.')
  ) as x(cls, author, title, body)
 where not exists (select 1 from public.announcements a where a.class_id = x.cls::uuid);

-- Progres materi mandiri peserta demo
insert into public.lesson_progress (user_id, lesson_id, watched_pct, completed_at)
select p.id, l.lesson::uuid, 100, now() - interval '5 days'
  from public.profiles p
  cross join (values ('de000000-0000-4000-8000-000000000005'), ('de000000-0000-4000-8000-000000000006'),
                     ('de000000-0000-4000-8000-000000000007')) l(lesson)
 where p.email = 'peserta@nahwa.test'
on conflict (user_id, lesson_id) do nothing;

commit;

-- Ringkasan
select k.code, k.title, k.status, k.starts_on, k.ends_on, k.session_count,
       (select count(*) from public.sessions s where s.class_id = k.id) sesi,
       (select count(*) from public.class_members m where m.class_id = k.id and m.status = 'active') peserta,
       (select count(*) from public.class_session_plans p where p.class_id = k.id) materi
  from public.classes k where k.id::text like 'dc000000-%' order by k.starts_on;
