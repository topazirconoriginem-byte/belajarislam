-- =============================================================================
-- DEMO SEED silabus dewasa — idempoten, hanya menyentuh akun *@nahwa.test dan baris
-- ber-ID tetap (d0/dc). Jalankan sebagai postgres. Prasyarat: migrasi s.d. 0038, seed.sql,
-- dan akun dasar (peserta@, pesertaakhwat@, ustadz@, ustadzah@, musyrif@, musyrifah@, admin@
-- nahwa.test). Untuk mengulang dari awal: demo_reset.sql lalu file ini.
--
-- Isi: 21 akun murid (password = peserta@nahwa.test), libur nasional, profil pengajar dan rekening CONTOH, dan 12 kelas kelompok campuran:
-- satu per level silabus (Tahsin 21–26, Agama Islam 21–26) dengan status beragam, plus satu
-- order kelompok yang menunggu konfirmasi dan satu privat lunas yang menunggu jadwal, dan satu trial untuk tiap status.
-- Tanggal relatif terhadap hari dijalankan.
-- =============================================================================
begin;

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
  (13, 'laila@nahwa.test',   'Laila Safitri',   'akhwat'), (14, 'zahra@nahwa.test',  'Zahra Amalia',   'akhwat'),
  (15, 'aulia@nahwa.test',   'Aulia Rahma',     'akhwat'), (16, 'rania@nahwa.test',  'Rania Fitri',    'akhwat'),
  (17, 'dewi@nahwa.test',    'Dewi Anggraini',  'akhwat'), (18, 'intan@nahwa.test',  'Intan Permata',  'akhwat'),
  (19, 'sekar@nahwa.test',   'Sekar Ayu',       'akhwat'), (20, 'galih@nahwa.test',  'Galih Wibowo',   'ikhwan'),
  (21, 'naufal@nahwa.test',  'Naufal Hidayat',  'ikhwan')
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
-- Rekening & profil pengajar contoh; ganti dengan data asli sebelum go-live. Rekening hanya diisi bila kosong.
-- Profil 4 akun demo selalu ditimpa dan sanadnya dikosongkan: klaim karangan tidak boleh tampil sebagai fakta.
-- Teks rekening harus sama persis dengan yang dihapus demo_reset.sql.
-- ---------------------------------------------------------------------------
update public.policy_settings
   set value = to_jsonb('DATA CONTOH, JANGAN TRANSFER. Bank Contoh 000-000-0000 a.n. ilmuone (contoh)'::text)
 where key = 'payment.manual_instructions' and value = '""'::jsonb;

update public.teacher_profiles t
   set headline = 'Profil contoh: ' || d.headline,
       bio = 'Profil contoh untuk uji coba, bukan pengajar sebenarnya. ' || d.bio,
       method_sanad = null
  from (values
    ('ustadz@nahwa.test',    'pengajar Tahsin',     'Mendampingi peserta dewasa memperbaiki bacaan dari huruf tunggal sampai lancar.'),
    ('ustadzah@nahwa.test',  'pengajar Tahsin dan Agama Islam', 'Mendampingi peserta dewasa belajar membaca Al-Qur''an dan dasar ibadah harian.'),
    ('musyrif@nahwa.test',   'pengajar Agama Islam', 'Membahas akidah dan ibadah harian dengan contoh sehari-hari.'),
    ('musyrifah@nahwa.test', 'pengajar Agama Islam', 'Membahas ibadah harian dan muamalah dengan contoh sehari-hari.')
  ) as d(email, headline, bio)
  join public.profiles p on p.email = d.email
 where t.user_id = p.id;

-- ---------------------------------------------------------------------------
-- 12 kelas. ID: …a0NN = Tahsin level NN, …b0NN = Agama Islam level NN.
-- days = jarak tanggal mulai dari hari ini; satu pertemuan 60 menit per pekan.
-- ---------------------------------------------------------------------------
create temp table demo_cls on commit drop as
select ('dc000000-0000-4000-8000-00000000' || t.key)::uuid id, ('dc100000-0000-4000-8000-00000000' || t.key)::uuid product_id,
       l.id level_id, l.title || ' — ' || t.label title, l.session_count,
       l.session_count * (public.setting('pricing.group_per_session'))::bigint price,
       t.grp, p.id teacher_id, t.capacity, t.status, current_date + t.days starts_on,
       jsonb_build_array(jsonb_build_object('weekday', extract(dow from current_date + t.days)::int, 'time', t.at, 'minutes', 60)) schedule
  from (values
    ('a021', 'tahsin', 21, 'Pagi',  null, 'ustadzah@nahwa.test',  10, 'open',       12, '08:00'),
    ('a022', 'tahsin', 22, 'Malam', null, 'ustadz@nahwa.test',    10, 'open',        9, '19:30'),
    ('a023', 'tahsin', 23, 'Subuh', null, 'ustadz@nahwa.test',     8, 'running',   -10, '05:30'),
    ('a024', 'tahsin', 24, 'Sore',  null, 'ustadzah@nahwa.test',   8, 'confirmed',   4, '16:00'),
    ('a025', 'tahsin', 25, 'Siang', null, 'ustadzah@nahwa.test',   8, 'running',   -34, '13:00'),
    ('a026', 'tahsin', 26, 'Malam', null, 'ustadz@nahwa.test',     8, 'draft',      28, '20:45'),
    ('b021', 'pai',    21, 'Malam', null, 'ustadzah@nahwa.test',   8, 'running',   -56, '19:30'),
    ('b022', 'pai',    22, 'Malam', null, 'musyrifah@nahwa.test', 10, 'open',       10, '19:30'),
    ('b023', 'pai',    23, 'Malam', null, 'musyrif@nahwa.test',    6, 'confirmed',   6, '19:30'),
    ('b024', 'pai',    24, 'Pagi',  null, 'musyrif@nahwa.test',    8, 'running',   -16, '08:00'),
    ('b025', 'pai',    25, 'Pagi',  null, 'ustadzah@nahwa.test',   8, 'running',   -38, '09:30'),
    ('b026', 'pai',    26, 'Sore',  null, 'musyrif@nahwa.test',    8, 'draft',      25, '16:00')
  ) as t(key, prog, num, label, grp, teacher_email, capacity, status, days, at)
  join public.programs pr on pr.slug = t.prog
  join public.levels l on l.program_id = pr.id and l.number = t.num
  join public.profiles p on p.email = t.teacher_email
 where not exists (select 1 from public.classes c where c.id = ('dc000000-0000-4000-8000-00000000' || t.key)::uuid);

insert into public.products (id, kind, name, price_idr, level_id)
select product_id, 'group_class', title, price, level_id from demo_cls on conflict (id) do nothing;

insert into public.classes (id, title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota,
                            status, schedule, starts_on, session_count, price_product_id, created_by, quota_deadline)
select id, title, level_id, 'group', 'adult', grp::public.learning_group, teacher_id, capacity, 4,
       status::public.class_status, schedule, starts_on, session_count, product_id,
       (select id from public.profiles where email = 'admin@nahwa.test'),
       case when status <> 'draft' then (starts_on - 3)::timestamptz end
  from demo_cls;
update public.products p set class_id = c.id from demo_cls c where p.id = c.product_id;

-- Pertemuan (kecuali draf); yang sudah lewat ditandai selesai
insert into public.sessions (class_id, teacher_id, start_at, end_at, seq, status, completed_at, notes)
select c.id, c.teacher_id, d.start_at, d.end_at, d.seq,
       case when d.end_at < now() then 'completed'::public.session_status else 'scheduled' end,
       case when d.end_at < now() then d.end_at end,
       case when d.end_at < now() then 'Pertemuan lancar. Ulangi materi 10 menit sehari sebelum pertemuan berikutnya.' end
  from demo_cls c
  join public.classes k on k.id = c.id
  cross join lateral public.fn_plan_session_dates(k.schedule, k.starts_on, k.session_count, k.schedule_timezone) d
 where c.status <> 'draft';
update public.classes k set ends_on = x.last_day
  from (select class_id, (max(start_at) at time zone 'Asia/Jakarta')::date last_day from public.sessions
         where class_id in (select id from demo_cls) group by class_id) x
 where k.id = x.class_id;

insert into public.session_meeting_links (session_id, join_url, passcode)
select s.id, 'https://zoom.us/j/0000000000?demo=' || s.seq, 'ilmuone'
  from public.sessions s where s.class_id in (select id from demo_cls) and s.status = 'scheduled'
on conflict (session_id) do nothing;

-- Peserta
insert into public.class_members (class_id, user_id, status, enrolled_reason, enrolled_by)
select c.id, p.id, 'active', 'Data demo', (select id from public.profiles where email = 'admin@nahwa.test')
  from (values
    ('a021', '{laila,zahra,hana}'::text[]),
    ('a022', '{zaid,umar,rizki,yusuf}'),
    ('a023', '{peserta,bilal,fajar,hamzah,irfan}'),
    ('a024', '{pesertaakhwat,nadia,salma,maryam}'),
    ('a025', '{aulia,rania,dewi,intan}'),
    ('b021', '{pesertaakhwat,nadia,hana,laila,zahra}'),
    ('b022', '{salma,maryam,intan}'),
    ('b023', '{bilal,fajar,hamzah,umar,yusuf,rizki}'),
    ('b024', '{peserta,irfan,zaid,galih}'),
    ('b025', '{aulia,rania,dewi,sekar}')
  ) as x(key, names)
  join demo_cls c on right(c.id::text, 4) = x.key
  join public.profiles p on p.email in (select n || '@nahwa.test' from unnest(x.names) n);

insert into public.waitlist_entries (class_id, user_id, status)
select c.id, p.id, 'waiting' from demo_cls c join public.profiles p on p.email = 'naufal@nahwa.test'
 where right(c.id::text, 4) = 'b023'
on conflict (class_id, user_id) do nothing;

-- Presensi & nilai. Agama Islam Pemula 1 dan Akhir 1 hadir penuh agar memenuhi syarat kelulusan.
insert into public.attendance (session_id, user_id, status, marked_by, marked_at, score, teacher_note)
select s.id, m.user_id, v.st::public.attendance_status, s.teacher_id, s.end_at,
       case when v.st in ('present', 'late') then 3 + abs(hashtext(p.email || s.seq)) % 3 end,
       case when v.st in ('present', 'late') then
         (array['Sudah bagus, pertahankan.', 'Ulangi contoh yang tadi dikoreksi.', 'Aktif bertanya dan makin lancar.'])[1 + abs(hashtext(p.email || s.seq)) % 3] end
  from public.sessions s
  join public.class_members m on m.class_id = s.class_id
  join public.profiles p on p.id = m.user_id
  cross join lateral (select case when right(s.class_id::text, 4) in ('b021', 'b025') then 'present'
    else (array['present', 'present', 'present', 'late', 'present', 'excused', 'present', 'absent'])[1 + abs(hashtext(s.seq || p.email)) % 8] end st) v
 where s.class_id in (select id from demo_cls) and s.status = 'completed'
on conflict (session_id, user_id) do nothing;

insert into public.announcements (class_id, author_id, title, body)
select c.id, c.teacher_id, x.title, x.body
  from (values
    ('a023', 'Pertemuan berikutnya', 'Kita lanjut sesuai rencana. Siapkan mushaf dan ulangi contoh dari pertemuan lalu.'),
    ('a025', 'Persiapan uji capaian', 'Pertemuan terakhir berisi sepuluh titik uji bacaan. Lulus bila benar minimal 8 dari 10.'),
    ('b023', 'Kelas siap dimulai', 'Kuota sudah terpenuhi. Masuk Zoom 5 menit sebelum mulai.')
  ) as x(key, title, body) join demo_cls c on right(c.id::text, 4) = x.key;

-- ---------------------------------------------------------------------------
-- Uji capaian & kelulusan lewat RPC yang sama dengan aplikasi
--   Agama Islam Pemula 1: selesai; 3 lulus bersertifikat, 2 perlu uji ulang
--   Agama Islam Akhir 1 : semua lulus uji, menunggu persetujuan musyrifah
-- ---------------------------------------------------------------------------
create or replace function pg_temp.act_as(p_email text) returns void language plpgsql as $$
declare v uuid := (select id from public.profiles where email = p_email);
begin
  perform set_config('request.jwt.claim.sub', v::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;

do $$
declare c1 uuid := (select id from demo_cls where right(id::text, 4) = 'b021');
        c2 uuid := (select id from demo_cls where right(id::text, 4) = 'b025'); r record; v_exam uuid;
begin
  if c1 is not null then
    for r in select p.id, x.correct from (values ('pesertaakhwat', 9), ('nadia', 8), ('hana', 10), ('laila', 6), ('zahra', 7)) x(n, correct)
               join public.profiles p on p.email = x.n || '@nahwa.test' loop
      perform pg_temp.act_as('ustadzah@nahwa.test');
      perform public.rpc_record_outcome_check(c1, r.id, 'akidah_thaharah', r.correct, true,
                case when r.correct < 8 then 'Ulangi sifat wajib dan mustahil bagi Allah, lalu uji ulang.' end);
      if r.correct >= 8 then
        v_exam := public.rpc_submit_level_completion(c1, r.id);
        perform pg_temp.act_as('musyrifah@nahwa.test');
        perform public.rpc_decide_level_exam(v_exam, true);
      end if;
    end loop;
    update public.classes set status = 'completed' where id = c1;
  end if;
  if c2 is not null then
    perform pg_temp.act_as('ustadzah@nahwa.test');
    for r in select user_id id from public.class_members where class_id = c2 loop
      perform public.rpc_record_outcome_check(c2, r.id, 'muamalah', 9);
      perform public.rpc_record_outcome_check(c2, r.id, 'hafalan', null, true);
      perform public.rpc_submit_level_completion(c2, r.id);
    end loop;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Pembayaran manual: satu order kelompok menunggu konfirmasi, satu privat lunas menunggu jadwal
-- ---------------------------------------------------------------------------
do $$
declare v_cls record; v_user uuid; v_order uuid;
begin
  select * into v_cls from demo_cls where right(id::text, 4) = 'b022';
  if not found then return; end if;
  v_user := (select id from public.profiles where email = 'sekar@nahwa.test');
  perform pg_temp.act_as('sekar@nahwa.test');
  v_order := public.rpc_create_order(v_cls.product_id, v_user, v_cls.id);
  update public.orders set gateway = 'manual' where id = v_order;
  v_user := (select id from public.profiles where email = 'galih@nahwa.test');
  perform pg_temp.act_as('galih@nahwa.test');
  v_order := public.rpc_create_order((select p.id from public.products p join public.levels l on l.id = p.level_id join public.programs pr on pr.id = l.program_id
                                       where p.kind = 'private_credits' and p.active and pr.slug = 'tahsin' and l.number = 21 limit 1), v_user);
  perform pg_temp.act_as('admin@nahwa.test');
  perform public.rpc_confirm_manual_payment(v_order, 'Data demo');
end $$;

-- ---------------------------------------------------------------------------
-- Trial 1-on-1: satu per status, lewat RPC yang sama dengan aplikasi
-- ---------------------------------------------------------------------------
insert into public.teacher_meeting_rooms (teacher_id, join_url)
select t.user_id, 'https://zoom.us/j/0000000000?demo=trial' from public.teacher_profiles t join public.profiles p on p.id = t.user_id
 where p.email in ('ustadz@nahwa.test', 'ustadzah@nahwa.test') on conflict (teacher_id) do nothing;
insert into public.teacher_availability (teacher_id, weekday, start_time, end_time)
select t.user_id, g, '10:00', '12:00' from public.teacher_profiles t join public.profiles p on p.id = t.user_id, generate_series(0, 6) g
 where p.email in ('ustadz@nahwa.test', 'ustadzah@nahwa.test')
   and not exists (select 1 from public.teacher_availability a where a.teacher_id = t.user_id);

do $$
declare r record; s record; v_user uuid; v_trial public.trials; v_prog uuid := (select id from public.programs where slug = 'tahsin');
begin
  for r in select * from (values
    ('rizki', 'pending_payment', 'nol'), ('zahra', 'scheduled', 'terbata'), ('salma', 'completed', 'terbata'),
    ('umar', 'no_show', 'nol'), ('dewi', 'cancelled', 'nol'), ('naufal', 'expired', 'nol')) x(n, target, kondisi) loop
    v_user := (select id from public.profiles where email = r.n || '@nahwa.test');
    continue when v_user is null or exists (select 1 from public.trials where user_id = v_user);
    perform pg_temp.act_as(r.n || '@nahwa.test');
    select * into s from public.rpc_trial_slots(14) limit 1;
    if not found then raise notice 'Trial demo % dilewati: tidak ada jadwal', r.n; continue; end if;
    perform public.rpc_book_trial(v_prog, s.slot_start, s.teacher_id, jsonb_build_object('kondisi', r.kondisi));
    select * into v_trial from public.trials where user_id = v_user;
    if r.target = 'expired' then
      update public.orders set expires_at = now() - interval '1 minute' where id = v_trial.order_id;
      perform public.fn_release_expired_trials();
    elsif r.target <> 'pending_payment' then
      perform pg_temp.act_as('admin@nahwa.test');
      perform public.rpc_confirm_manual_payment(v_trial.order_id, 'Data demo');
      if r.target = 'cancelled' then
        perform public.rpc_cancel_trial(v_trial.id, 'Peserta berhalangan');
      elsif r.target in ('completed', 'no_show') then
        update public.sessions set start_at = start_at - interval '7 days', end_at = end_at - interval '7 days' where id = v_trial.session_id;
        perform set_config('request.jwt.claim.sub', v_trial.teacher_id::text, true);
        perform set_config('request.jwt.claims', jsonb_build_object('sub', v_trial.teacher_id, 'role', 'authenticated', 'aal', 'aal2')::text, true);
        perform public.rpc_submit_trial_result(v_trial.id, r.target = 'completed',
          case when r.target = 'completed' then (select id from public.levels where program_id = v_prog and number = 22) end, null,
          case when r.target = 'completed' then 'group' end,
          case when r.target = 'completed' then 'Huruf tunggal sudah dikenal. Latih sambungan huruf dan tasydid.' else 'Ditunggu 15 menit.' end);
      end if;
    end if;
  end loop;
end $$;

-- Akun demo tidak punya kotak masuk: jangan kirim notifikasinya
delete from public.notifications n using public.profiles p
 where p.id = n.user_id and p.email like '%@nahwa.test' and n.sent_at is null and n.created_at = now();

commit;

-- Ringkasan
select k.title, k.status, k.starts_on, k.session_count,
       (select count(*) from public.sessions s where s.class_id = k.id and s.status = 'completed') selesai,
       (select count(*) from public.class_members m where m.class_id = k.id) peserta
  from public.classes k where k.id::text like 'dc000000-0000-4000-8000-%' order by k.id;
