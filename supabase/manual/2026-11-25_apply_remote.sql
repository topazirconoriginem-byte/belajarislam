-- =============================================================================
-- Terapkan ke Supabase remote (project belajarislam) — 25 Nov 2026
-- Jalankan SEKALI di Dashboard → SQL Editor. Seluruh isi dalam satu transaksi:
-- gagal di tengah = tidak ada yang berubah.
--
-- Sudah ada di remote sebelum file ini: 0021 (enum score_subject live/quiz) dan
-- skema tabel 0022 (syllabus_topics + 3 tabel tautan, trigger, RLS).
-- Isi file ini: sisa 0022 (fungsi, hak akses, data pohon silabus), 0023, 0024, 0025,
-- lalu bagian PAI dari supabase/seed.sql (idempoten).
-- Setelah sukses, tandai riwayat migrasi bila memakai Supabase CLI:
--   supabase migration repair --status applied 20261125000022 20261125000023 20261125000024 20261125000025
-- =============================================================================
begin;

-- ===== 0022 (sisa) =====
-- ---------------------------------------------------------------------------
-- Tautkan topik (ganti seluruh set) — rencana sesi level, rencana sesi kelas, materi
-- ---------------------------------------------------------------------------
create or replace function public.rpc_set_plan_topics(p_scope text, p_plan uuid, p_topics uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare v_class uuid; n int;
begin
  if exists (select 1 from unnest(coalesce(p_topics, '{}')) x(id)
              where not exists (select 1 from public.syllabus_topics t where t.id = x.id and t.node_type = 'topic')) then
    perform public.nhw_raise('BAD_INPUT', 'Pilih topik (bukan pilar/komponen)');
  end if;
  if p_scope = 'level' then
    if not public.has_any_role(array['admin', 'content_reviewer']::public.app_role[]) then
      perform public.nhw_raise('FORBIDDEN', 'Hanya admin/tim kurikulum');
    end if;
    if not exists (select 1 from public.level_session_plans where id = p_plan) then perform public.nhw_raise('NOT_FOUND', 'Rencana sesi tidak ditemukan'); end if;
    delete from public.level_session_plan_topics where plan_id = p_plan;
    insert into public.level_session_plan_topics (plan_id, topic_id) select p_plan, x from unnest(coalesce(p_topics, '{}')) x on conflict do nothing;
  elsif p_scope = 'class' then
    select class_id into v_class from public.class_session_plans where id = p_plan;
    if v_class is null then perform public.nhw_raise('NOT_FOUND', 'Rencana sesi tidak ditemukan'); end if;
    if not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya admin'); end if;
    delete from public.class_session_plan_topics where plan_id = p_plan;
    insert into public.class_session_plan_topics (plan_id, topic_id) select p_plan, x from unnest(coalesce(p_topics, '{}')) x on conflict do nothing;
  else
    perform public.nhw_raise('BAD_INPUT', 'Cakupan tidak dikenal');
  end if;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.rpc_set_lesson_topics(p_lesson uuid, p_topics uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.has_any_role(array['admin', 'content_reviewer']::public.app_role[]) then
    perform public.nhw_raise('FORBIDDEN', 'Hanya admin/tim kurikulum');
  end if;
  if exists (select 1 from unnest(coalesce(p_topics, '{}')) x(id)
              where not exists (select 1 from public.syllabus_topics t where t.id = x.id and t.node_type = 'topic')) then
    perform public.nhw_raise('BAD_INPUT', 'Pilih topik (bukan pilar/komponen)');
  end if;
  delete from public.lesson_topics where lesson_id = p_lesson;
  insert into public.lesson_topics (lesson_id, topic_id) select p_lesson, x from unnest(coalesce(p_topics, '{}')) x on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Salin rencana sesi level ke kelas (menggantikan 0016): + topik
create or replace function public.fn_copy_level_session_plans(p_class uuid)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with ins as (
    insert into public.class_session_plans (class_id, seq, title, summary, objectives, body_md, source_plan_id)
    select p_class, lp.seq, lp.title, lp.summary, lp.objectives, lp.body_md, lp.id
      from public.level_session_plans lp
      join public.classes c on c.level_id = lp.level_id and c.id = p_class
    on conflict (class_id, seq) do nothing
    returning id, source_plan_id
  ), les as (
    insert into public.class_session_plan_lessons (plan_id, lesson_id, sort_order)
    select ins.id, l.lesson_id, l.sort_order from ins join public.level_session_plan_lessons l on l.plan_id = ins.source_plan_id
    returning plan_id
  )
  insert into public.class_session_plan_topics (plan_id, topic_id)
  select ins.id, t.topic_id from ins join public.level_session_plan_topics t on t.plan_id = ins.source_plan_id
  on conflict do nothing;
  select count(*) into n from public.class_session_plans where class_id = p_class;
  return n;
end $$;

revoke execute on function public.syllabus_topics_validate(), public.syllabus_topics_guard_delete() from public, anon, authenticated;
revoke execute on function public.rpc_set_plan_topics(text, uuid, uuid[]), public.rpc_set_lesson_topics(uuid, uuid[]) from public, anon;
grant execute on function public.rpc_set_plan_topics(text, uuid, uuid[]), public.rpc_set_lesson_topics(uuid, uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Seed pohon silabus (kode bertitik = jalur; induk diturunkan dari prefiks kode)
-- ---------------------------------------------------------------------------
create temp table _syl (code text, title text, summary text, node_type text, segments public.segment[], depth_note jsonb, sort_order int) on commit drop;
insert into _syl (code, title, summary, node_type, segments, depth_note, sort_order) values
  ('tahsin','Tahsin Al-Qur''an', 'Dari mengenal huruf sampai membaca dengan tajwid yang benar.', 'pillar', '{}', '{}', 1),
  ('tahsin.hijaiyah', 'Mengenal huruf hijaiyah', 'Bentuk dan bunyi 28 huruf, dari alif sampai ya.', 'component', '{}', '{}', 1),
  ('tahsin.hijaiyah.bentuk', 'Bentuk huruf', null, 'topic', '{}', '{}', 1),
  ('tahsin.hijaiyah.bunyi', 'Bunyi huruf', null, 'topic', '{}', '{}', 2),
  ('tahsin.hijaiyah.mirip', 'Huruf yang mirip', null, 'topic', '{}', '{}', 3),
  ('tahsin.harakat', 'Mengenal harakat', 'Fathah, kasrah, dhammah, tanwin, sukun, dan tasydid.', 'component', '{}', '{}', 2),
  ('tahsin.harakat.harakat_tanwin', 'Harakat & tanwin', null, 'topic', '{}', '{}', 1),
  ('tahsin.harakat.sukun_tasydid', 'Sukun & tasydid', null, 'topic', '{}', '{}', 2),
  ('tahsin.harakat.bersambung', 'Membaca bersambung', null, 'topic', '{}', '{}', 3),
  ('tahsin.makhraj', 'Makhraj & sifat huruf', 'Dari mana bunyi huruf keluar dan bagaimana karakternya.', 'component', '{}', '{}', 3),
  ('tahsin.makhraj.tempat', 'Tempat keluar huruf', null, 'topic', '{}', '{"child":"Menirukan bunyi dengan gerak mulut yang benar","adult":"Lima area makhraj dan latihan per huruf"}', 1),
  ('tahsin.makhraj.tebal_tipis', 'Tebal-tipis huruf', null, 'topic', '{}', '{}', 2),
  ('tahsin.makhraj.sifat', 'Sifat huruf', null, 'topic', '{}', '{}', 3),
  ('tahsin.tajwid', 'Tajwid', 'Aturan membaca, dipelajari bab demi bab.', 'component', '{}', '{}', 4),
  ('tahsin.tajwid.nun_sukun', 'Nun sukun & tanwin', null, 'topic', '{}', '{}', 1),
  ('tahsin.tajwid.mim_sukun', 'Mim sukun', null, 'topic', '{}', '{}', 2),
  ('tahsin.tajwid.ghunnah', 'Ghunnah', null, 'topic', '{}', '{}', 3),
  ('tahsin.tajwid.lam_tarif', 'Lam ta''rif', null, 'topic', '{}', '{}', 4),
  ('tahsin.tajwid.mad', 'Mad', null, 'topic', '{}', '{}', 5),
  ('tahsin.tajwid.qalqalah', 'Qalqalah', null, 'topic', '{}', '{}', 6),
  ('tahsin.tajwid.ra_lam', 'Ra & lam jalalah', null, 'topic', '{}', '{}', 7),
  ('tahsin.tajwid.waqaf', 'Waqaf & ibtida''', null, 'topic', '{}', '{}', 8),

  ('pai', 'Agama Islam', 'Dasar-dasar iman, ibadah, dan adab — disesuaikan dengan usia.', 'pillar', '{}', '{}', 2),
  ('pai.akidah', 'Akidah & akhlak', 'Mengenal Allah, rukun Islam & iman, serta adab sehari-hari.', 'component', '{}', '{}', 1),
  ('pai.akidah.rukun_islam', 'Rukun Islam', null, 'topic', '{}', '{"child":"Lima rukun Islam lewat lagu & gerakan","adult":"Makna dan kedudukan tiap rukun"}', 1),
  ('pai.akidah.rukun_iman', 'Rukun iman', null, 'topic', '{}', '{"child":"Enam rukun iman lewat cerita","adult":"Dalil dan konsekuensi tiap rukun"}', 2),
  ('pai.akidah.nabi_malaikat', 'Mengenal nabi & malaikat', null, 'topic', '{}', '{}', 3),
  ('pai.akidah.sifat_allah', 'Sifat wajib & mustahil bagi Allah', null, 'topic', '{minor,adult}', '{}', 4),
  ('pai.akidah.sifat_rasul', 'Sifat wajib & mustahil bagi rasul', null, 'topic', '{minor,adult}', '{}', 5),
  ('pai.akidah.asmaul_husna', 'Asmaul husna', null, 'topic', '{}', '{"child":"Beberapa nama Allah lewat lagu","adult":"Makna dan penghayatan"}', 6),
  ('pai.akidah.adab_harian', 'Adab harian', null, 'topic', '{}', '{}', 7),
  ('pai.akidah.kalimat_thayyibah', 'Kalimat thayyibah', null, 'topic', '{}', '{}', 8),
  ('pai.fiqh', 'Fiqh', 'Tata cara ibadah dan aturan Islam dalam urusan sehari-hari.', 'component', '{}', '{}', 2),
  ('pai.fiqh.ibadah', 'Fiqh ibadah', 'Tata cara ibadah wajib dan sunnah.', 'subcomponent', '{}', '{}', 1),
  ('pai.fiqh.ibadah.thaharah', 'Thaharah (bersuci)', null, 'topic', '{}', '{"child":"Urutan wudhu dengan praktik","adult":"Najis, wudhu, mandi wajib, tayamum"}', 1),
  ('pai.fiqh.ibadah.shalat', 'Shalat & niat shalat fardhu', null, 'topic', '{}', '{"child":"Gerakan dan bacaan pendek shalat","adult":"Syarat, rukun, pembatal, niat"}', 2),
  ('pai.fiqh.ibadah.puasa', 'Puasa', null, 'topic', '{}', '{}', 3),
  ('pai.fiqh.ibadah.zakat', 'Zakat', null, 'topic', '{}', '{}', 4),
  ('pai.fiqh.ibadah.haji_umrah', 'Haji & umrah', null, 'topic', '{minor,adult}', '{}', 5),
  ('pai.fiqh.ibadah.qurban_aqiqah', 'Qurban & aqiqah', null, 'topic', '{minor,adult}', '{}', 6),
  ('pai.fiqh.muamalah', 'Fiqh muamalah', 'Aturan Islam dalam urusan harta sehari-hari (kelas dewasa).', 'subcomponent', '{minor,adult}', '{}', 2),
  ('pai.fiqh.muamalah.jual_beli', 'Jual beli', null, 'topic', '{minor,adult}', '{}', 1),
  ('pai.fiqh.muamalah.sewa', 'Sewa-menyewa', null, 'topic', '{adult}', '{}', 2),
  ('pai.fiqh.muamalah.utang', 'Utang piutang', null, 'topic', '{minor,adult}', '{}', 3),
  ('pai.fiqh.muamalah.syirkah', 'Kerja sama usaha', null, 'topic', '{adult}', '{}', 4),
  ('pai.fiqh.muamalah.ziswaf', 'Infak, sedekah, wakaf', null, 'topic', '{minor,adult}', '{}', 5),
  ('pai.hafalan', 'Hafalan & doa harian', 'Surat juz 30, surat pilihan, dan doa untuk aktivitas sehari-hari.', 'component', '{}', '{}', 3),
  ('pai.hafalan.tahfidz', 'Hafalan surat', 'Juz 30 dan surat pilihan, dihafal bertahap.', 'subcomponent', '{}', '{}', 1),
  ('pai.hafalan.tahfidz.juz_30', 'Juz 30', null, 'topic', '{}', '{}', 1),
  ('pai.hafalan.tahfidz.surat_pilihan', 'Surat pilihan', null, 'topic', '{}', '{}', 2),
  ('pai.hafalan.doa', 'Doa harian', 'Doa untuk aktivitas sehari-hari.', 'subcomponent', '{}', '{}', 2),
  ('pai.hafalan.doa.tidur', 'Doa tidur & bangun tidur', null, 'topic', '{}', '{}', 1),
  ('pai.hafalan.doa.makan', 'Doa sebelum & sesudah makan', null, 'topic', '{}', '{}', 2),
  ('pai.hafalan.doa.wc', 'Doa masuk & keluar kamar mandi', null, 'topic', '{}', '{}', 3),
  ('pai.hafalan.doa.masjid', 'Doa masuk & keluar masjid', null, 'topic', '{}', '{}', 4),
  ('pai.hafalan.doa.rumah', 'Doa keluar & masuk rumah', null, 'topic', '{}', '{}', 5),
  ('pai.hafalan.doa.kendaraan', 'Doa naik kendaraan', null, 'topic', '{}', '{}', 6),
  ('pai.hafalan.doa.orang_tua', 'Doa untuk kedua orang tua', null, 'topic', '{}', '{}', 7),
  ('pai.tematik', 'Qur''an & hadits tematik', 'Memahami makna ayat dan hadits pilihan beserta kisah turunnya.', 'component', '{}', '{}', 4),
  ('pai.tematik.nuzulul_quran', 'Turunnya Al-Qur''an', null, 'topic', '{}', '{}', 1),
  ('pai.tematik.asbabun_nuzul', 'Makna surat & asbabun nuzul (mis. Al-Fil)', null, 'topic', '{}', '{}', 2),
  ('pai.tematik.wajib_puasa', 'Ayat kewajiban puasa Ramadhan', null, 'topic', '{minor,adult}', '{}', 3),
  ('pai.tematik.wajib_zakat', 'Ayat kewajiban zakat', null, 'topic', '{minor,adult}', '{}', 4),
  ('pai.tematik.birrul_walidain', 'Berbakti pada orang tua (larangan berkata "ah")', null, 'topic', '{}', '{}', 5),
  ('pai.tematik.isra_miraj', 'Isra Mi''raj', null, 'topic', '{}', '{}', 6),
  ('pai.sejarah', 'Kisah nabi & sejarah Islam', 'Kisah teladan para nabi dan perjalanan umat Islam.', 'component', '{}', '{}', 5),
  ('pai.sejarah.kisah_nabi', 'Kisah para nabi', null, 'topic', '{}', '{}', 1),
  ('pai.sejarah.ulul_azmi', 'Nabi ulul azmi', null, 'topic', '{}', '{}', 2),
  ('pai.sejarah.sirah', 'Sirah Nabi Muhammad ﷺ', null, 'topic', '{}', '{"child":"Masa kecil & akhlak Rasulullah ﷺ","adult":"Fase Makkah, hijrah, dan Madinah"}', 3),
  ('pai.sejarah.khulafaur_rasyidin', 'Khulafaur rasyidin', null, 'topic', '{minor,adult}', '{}', 4),
  ('pai.sejarah.bulan_hijriyah', 'Bulan hijriyah', null, 'topic', '{}', '{}', 5);

-- Sisipkan per kedalaman agar induk (prefiks kode) sudah ada
do $$
declare d int;
begin
  for d in 1 .. 4 loop
    insert into public.syllabus_topics (parent_id, code, title, summary, node_type, segments, depth_note, sort_order)
    select p.id, s.code, s.title, s.summary, s.node_type, s.segments, s.depth_note, s.sort_order
      from _syl s
      left join public.syllabus_topics p on s.node_type <> 'pillar' and p.code = regexp_replace(s.code, '\.[^.]+$', '')
     where cardinality(string_to_array(s.code, '.')) = d and (s.node_type = 'pillar' or p.id is not null)
    on conflict (code) do nothing;
  end loop;
end $$;


-- ===== 0023 competency_domains =====
-- =============================================================================
-- 0023 Kompetensi multi-domain & bab tajwid (PLAN Silabus Fase 2, gap G3/G4)
--  * competencies.domain: tilawah | hafalan | pemahaman | praktik | adab
--  * competencies.parent_id: sub-kompetensi (bab tajwid di bawah 'tajwid').
--    Skor induk = skor TERENDAH sub-kompetensi yang sudah dinilai (keputusan: min, agar
--    kelulusan tidak menutupi kelemahan satu bab); tanpa skor sub → skor langsung induk.
--  * Kompetensi PAI: pemahaman (otomatis dari kuis), hafalan, praktik (dinilai live), adab
--    (observasi; tidak boleh jadi syarat kelulusan kelas anak — ditegakkan di DB).
--  * Penilaian live oleh pengajar per sesi (subject 'live') tanpa rekaman.
-- =============================================================================

alter table public.competencies add column if not exists domain text not null default 'tilawah';
alter table public.competencies add constraint competencies_domain check (domain in ('tilawah', 'hafalan', 'pemahaman', 'praktik', 'adab'));
alter table public.competencies add column if not exists parent_id uuid references public.competencies (id);
alter table public.competencies add constraint competencies_not_own_parent check (parent_id is null or parent_id <> id);
create index if not exists competencies_parent on public.competencies (parent_id);

create or replace function public.competencies_validate()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.parent_id is not null and exists (select 1 from public.competencies where id = new.parent_id and parent_id is not null) then
    perform public.nhw_raise('BAD_INPUT', 'Sub-kompetensi hanya satu tingkat');
  end if;
  return new;
end $$;
create trigger competencies_validate before insert or update of parent_id on public.competencies
  for each row execute function public.competencies_validate();

-- ---------------------------------------------------------------------------
-- Kompetensi baru
-- ---------------------------------------------------------------------------
insert into public.competencies (code, name, domain, sort_order, description, descriptors) values
  ('tj_nun_sukun',     'Tajwid · Nun sukun & tanwin', 'tilawah', 41, 'Izhar, idgham, iqlab, dan ikhfa'' saat bertemu nun mati atau tanwin.', '{}'),
  ('tj_mim_sukun',     'Tajwid · Mim sukun',          'tilawah', 42, 'Ikhfa'' syafawi, idgham mimi, dan izhar syafawi.', '{}'),
  ('tj_ghunnah',       'Tajwid · Ghunnah',            'tilawah', 43, 'Dengung pada nun dan mim bertasydid, tepat panjangnya.', '{}'),
  ('tj_lam_tarif',     'Tajwid · Lam ta''rif',        'tilawah', 44, 'Alif lam qamariyah (dibaca jelas) dan syamsiyah (dilebur).', '{}'),
  ('tj_qalqalah',      'Tajwid · Qalqalah',           'tilawah', 45, 'Pantulan pada huruf qaf, tha, ba, jim, dal saat mati.', '{}'),
  ('tj_ra_lam',        'Tajwid · Ra & lam jalalah',   'tilawah', 46, 'Tebal-tipis huruf ra dan lafaz Allah.', '{}'),
  ('pai_pemahaman',    'Pemahaman materi',            'pemahaman', 60, 'Memahami isi materi agama; dinilai dari kuis dan tanya jawab.', '{}'),
  ('pai_hafalan',      'Hafalan surat & doa',         'hafalan',   61, 'Hafal surat dan doa yang dipelajari, lancar dan benar bacaannya.', '{}'),
  ('pai_praktik',      'Praktik ibadah',              'praktik',   62, 'Mempraktikkan wudhu, shalat, dan ibadah lain dengan urutan yang benar.', '{}'),
  ('pai_adab',         'Adab (catatan pengajar)',     'adab',      63, 'Catatan pengamatan pengajar tentang adab; bukan syarat kelulusan anak.', '{}')
on conflict (code) do nothing;

update public.competencies c set parent_id = p.id
  from public.competencies p
 where p.code = 'tajwid' and c.code like 'tj\_%' and c.parent_id is null;

update public.competencies set descriptors = jsonb_build_object(
  '1', 'Belum: masih sering keliru, perlu dibimbing langsung',
  '2', 'Berkembang: benar sebagian, kesalahan masih berulang',
  '3', 'Cakap: umumnya benar, kesalahan kecil dan jarang',
  '4', 'Mahir: konsisten benar dan stabil tanpa bantuan')
 where descriptors = '{}'::jsonb;

-- Adab anak tidak dinilai sebagai syarat kelulusan (hindari "menilai akhlak" anak dengan angka)
create or replace function public.level_competencies_validate()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.required
     and exists (select 1 from public.competencies c where c.id = new.competency_id and c.domain = 'adab')
     and exists (select 1 from public.levels l where l.id = new.level_id and l.segment = 'child') then
    perform public.nhw_raise('ADAB_NOT_REQUIRED', 'Adab anak dicatat sebagai pengamatan, tidak boleh jadi syarat kelulusan');
  end if;
  return new;
end $$;
create trigger level_competencies_validate before insert or update on public.level_competencies
  for each row execute function public.level_competencies_validate();

-- ---------------------------------------------------------------------------
-- Template rubrik bawaan baru
-- ---------------------------------------------------------------------------
with t as (
  insert into public.rubric_templates (name, description, is_system)
  select x.name, x.description, true from (values
    ('PAI Anak', 'Pemahaman lewat tanya jawab/kuis, hafalan doa, dan praktik ibadah sederhana. Adab sebagai catatan, bukan syarat lulus.'),
    ('PAI Dewasa', 'Pemahaman materi dan praktik ibadah; hafalan sebagai pelengkap.'),
    ('Tahfidz & Doa', 'Hafalan surat dan doa dengan bacaan yang benar dan lancar.'),
    ('Tajwid per bab', 'Bab-bab tajwid dinilai terpisah agar kelemahan per bab terlihat.')
  ) as x(name, description)
  where not exists (select 1 from public.rubric_templates r where r.name = x.name and r.is_system)
  returning id, name
)
insert into public.rubric_template_items (template_id, competency_id, required, min_score, sort_order)
select t.id, c.id, x.required, x.min_score, x.ord
  from t
  join (values
    ('PAI Anak', 'pai_pemahaman', true, 2, 1), ('PAI Anak', 'pai_hafalan', true, 2, 2),
    ('PAI Anak', 'pai_praktik', true, 2, 3), ('PAI Anak', 'pai_adab', false, 1, 4),
    ('PAI Dewasa', 'pai_pemahaman', true, 3, 1), ('PAI Dewasa', 'pai_praktik', true, 3, 2), ('PAI Dewasa', 'pai_hafalan', false, 2, 3),
    ('Tahfidz & Doa', 'pai_hafalan', true, 3, 1), ('Tahfidz & Doa', 'kelancaran', true, 3, 2), ('Tahfidz & Doa', 'tajwid', true, 2, 3),
    ('Tajwid per bab', 'tj_nun_sukun', true, 3, 1), ('Tajwid per bab', 'tj_mim_sukun', true, 3, 2), ('Tajwid per bab', 'tj_ghunnah', true, 3, 3),
    ('Tajwid per bab', 'tj_lam_tarif', true, 3, 4), ('Tajwid per bab', 'tj_qalqalah', true, 3, 5), ('Tajwid per bab', 'tj_ra_lam', true, 3, 6),
    ('Tajwid per bab', 'mad', true, 3, 7), ('Tajwid per bab', 'waqaf', false, 2, 8)
  ) as x(tname, code, required, min_score, ord) on x.tname = t.name
  join public.competencies c on c.code = x.code;

-- ---------------------------------------------------------------------------
-- Progres (menggantikan 0009/0012/0019): skor induk = min sub-kompetensi; sumber skor
-- live & kuis ikut dihitung; nilai sesi tetap jadi cadangan selama belum ada skor rubrik.
-- ---------------------------------------------------------------------------
create or replace function public.fn_class_progress(p_class uuid, p_learner uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_c public.classes;
  w jsonb := public.setting('progress.weights');
  v_sess_total int; v_sess_attended int;
  v_asg_total int; v_asg_sent int;
  v_les_total int; v_les_done int;
  att numeric; rec numeric; les numeric; engagement numeric;
  v_comp jsonb; v_req int; v_met int; mastery numeric; v_savg numeric; v_scnt int; v_src text := 'rubric';
begin
  if not (p_learner = auth.uid() or public.is_guardian_of(p_learner) or public.is_class_teacher(p_class)
          or public.supervises_class(p_class) or public.is_ops()) then
    perform public.nhw_raise('FORBIDDEN', 'Tidak berwenang');
  end if;
  select * into v_c from public.classes where id = p_class;

  select count(*), count(*) filter (where a.status in ('present', 'late'))
    into v_sess_total, v_sess_attended
    from public.sessions s
    left join public.attendance a on a.session_id = s.id and a.user_id = p_learner
    left join public.bookings b on b.session_id = s.id
   where s.class_id = p_class and s.start_at <= now()
     and (s.status = 'completed' or (b.id is not null and b.status in ('no_show_learner', 'cancelled_late')))
     and not s.is_exam;

  select count(*), count(*) filter (where exists (
           select 1 from public.recitation_submissions r where r.assignment_id = a.id and r.user_id = p_learner and r.status <> 'draft'))
    into v_asg_total, v_asg_sent
    from public.assignments a
   where a.class_id = p_class and a.is_required and not a.is_exam and (a.due_at is null or a.due_at <= now() or exists (
           select 1 from public.recitation_submissions r where r.assignment_id = a.id and r.user_id = p_learner and r.status <> 'draft'));

  select count(*), count(lp.completed_at)
    into v_les_total, v_les_done
    from public.lessons l
    join public.modules m on m.id = l.module_id
    left join public.lesson_progress lp on lp.lesson_id = l.id and lp.user_id = p_learner
   where m.level_id = v_c.level_id and l.is_required and l.status = 'published';

  att := case when v_sess_total = 0 then null else v_sess_attended::numeric / v_sess_total end;
  rec := case when v_asg_total = 0 then null else v_asg_sent::numeric / v_asg_total end;
  les := case when v_les_total = 0 then null else v_les_done::numeric / v_les_total end;
  engagement := round(100 * (
      coalesce(att, 0) * (w->>'attendance')::numeric * (att is not null)::int
    + coalesce(rec, 0) * (w->>'recitation')::numeric * (rec is not null)::int
    + coalesce(les, 0) * (w->>'lesson')::numeric     * (les is not null)::int
  ) / nullif(
      (w->>'attendance')::numeric * (att is not null)::int
    + (w->>'recitation')::numeric * (rec is not null)::int
    + (w->>'lesson')::numeric     * (les is not null)::int, 0), 1);

  with latest as (
    select distinct on (rs.competency_id) rs.competency_id, rs.score
      from public.rubric_scores rs
      left join public.recitation_submissions s on rs.subject in ('submission', 'exam') and s.id = rs.subject_id
     where rs.learner_id = p_learner and rs.level_id = v_c.level_id and not rs.is_calibration
       and (rs.subject in ('exam', 'live', 'quiz') or (rs.subject = 'submission' and s.status = 'accepted'))
     order by rs.competency_id, rs.scored_at desc
  ), eff as (
    select lc.competency_id,
           coalesce((select min(l2.score) from public.competencies ch join latest l2 on l2.competency_id = ch.id
                      where ch.parent_id = lc.competency_id),
                    (select l1.score from latest l1 where l1.competency_id = lc.competency_id)) as score,
           (select jsonb_agg(jsonb_build_object('code', ch.code, 'name', ch.name, 'score', l3.score) order by ch.sort_order)
              from public.competencies ch join latest l3 on l3.competency_id = ch.id where ch.parent_id = lc.competency_id) as parts
      from public.level_competencies lc where lc.level_id = v_c.level_id
  ), hist as (
    select rs.competency_id, jsonb_agg(rs.score order by rs.scored_at) as trend
      from public.rubric_scores rs
     where rs.learner_id = p_learner and rs.level_id = v_c.level_id and not rs.is_calibration
     group by rs.competency_id
  )
  select jsonb_agg(jsonb_build_object(
           'competency_id', c.id, 'code', c.code, 'name', c.name, 'domain', c.domain, 'required', lc.required, 'min_score', lc.min_score,
           'score', e.score, 'parts', coalesce(e.parts, '[]'::jsonb), 'trend', coalesce(h.trend, '[]'::jsonb)) order by c.sort_order),
         count(*) filter (where lc.required),
         count(*) filter (where lc.required and e.score >= lc.min_score)
    into v_comp, v_req, v_met
    from public.level_competencies lc
    join public.competencies c on c.id = lc.competency_id
    left join eff e on e.competency_id = lc.competency_id
    left join hist h on h.competency_id = lc.competency_id
   where lc.level_id = v_c.level_id;

  mastery := case when coalesce(v_req, 0) = 0 then null else round(100.0 * v_met / v_req, 1) end;

  -- Cadangan: belum ada skor rubrik sama sekali → rata-rata nilai sesi / 5
  select avg(a.score), count(a.score) into v_savg, v_scnt
    from public.attendance a join public.sessions s on s.id = a.session_id
   where s.class_id = p_class and a.user_id = p_learner and a.score is not null;
  if v_scnt > 0 and not exists (select 1 from public.rubric_scores rs where rs.learner_id = p_learner and rs.level_id = v_c.level_id
                                   and not rs.is_calibration) then
    mastery := round(100.0 * v_savg / 5, 1);
    v_src := 'session';
  end if;

  return jsonb_build_object(
    'engagement', jsonb_build_object('pct', engagement,
       'attendance', jsonb_build_object('done', v_sess_attended, 'total', v_sess_total, 'pct', round(100 * att, 1)),
       'recitation', jsonb_build_object('done', v_asg_sent, 'total', v_asg_total, 'pct', round(100 * rec, 1)),
       'lessons',    jsonb_build_object('done', v_les_done, 'total', v_les_total, 'pct', round(100 * les, 1))),
    'mastery', jsonb_build_object('pct', mastery, 'source', v_src, 'session_avg', round(v_savg, 2), 'session_scored', coalesce(v_scnt, 0),
       'met', v_met, 'required', v_req, 'competencies', coalesce(v_comp, '[]'::jsonb))
  );
end $$;

-- ---------------------------------------------------------------------------
-- Ujian & koreksi: kompetensi induk terpenuhi lewat skor induk ATAU semua sub-kompetensi aktif
-- ---------------------------------------------------------------------------
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.rpc_review_submission(uuid,public.submission_status,text,jsonb,jsonb)'::regprocedure);
  n := replace(d, 'and not (p_scores ? lc.competency_id::text)) then',
'and not (p_scores ? lc.competency_id::text)
                            and not (exists (select 1 from public.competencies ch where ch.parent_id = lc.competency_id and ch.active)
                                     and not exists (select 1 from public.competencies ch where ch.parent_id = lc.competency_id
                                                      and ch.active and not (p_scores ? ch.id::text)))) then');
  if n = d then raise exception 'patch rpc_review_submission gagal'; end if;
  execute n;

  -- Normalisasi CRLF (sebagian migrasi lama tersimpan dengan CRLF) agar pencocokan multi-baris stabil
  d := replace(pg_get_functiondef('public.rpc_decide_level_exam(uuid,boolean,text,timestamptz)'::regprocedure), E'\r\n', E'\n');
  n := replace(d,
'  select bool_and(coalesce(rs.score, 0) >= lc.min_score) into v_exam_ok
    from public.level_competencies lc
    left join public.rubric_scores rs on rs.competency_id = lc.competency_id and rs.subject = ''exam'' and rs.subject_id = v_e.submission_id
   where lc.level_id = v_e.level_id and lc.required;',
'  select bool_and(coalesce(
           (select min(rs.score) from public.competencies ch join public.rubric_scores rs on rs.competency_id = ch.id
             where ch.parent_id = lc.competency_id and rs.subject = ''exam'' and rs.subject_id = v_e.submission_id),
           (select min(rs.score) from public.rubric_scores rs
             where rs.competency_id = lc.competency_id and rs.subject = ''exam'' and rs.subject_id = v_e.submission_id), 0) >= lc.min_score)
    into v_exam_ok
    from public.level_competencies lc
   where lc.level_id = v_e.level_id and lc.required;');
  if n = d then raise exception 'patch rpc_decide_level_exam gagal'; end if;
  execute n;
end $$;

-- ---------------------------------------------------------------------------
-- Penilaian live per sesi (tanpa rekaman). p_scores: {"<competency_id>": 1..4}
-- ---------------------------------------------------------------------------
create or replace function public.rpc_score_live(p_session uuid, p_learner uuid, p_scores jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_s public.sessions;
  v_level uuid;
  k text; v jsonb; n int := 0; v_score int;
begin
  select * into v_s from public.sessions where id = p_session;
  if not found or v_s.status = 'cancelled' then perform public.nhw_raise('NOT_FOUND', 'Sesi tidak ditemukan'); end if;
  if not (v_s.teacher_id = auth.uid() or public.is_class_teacher(v_s.class_id) or public.supervises_class(v_s.class_id)) then
    perform public.nhw_raise('FORBIDDEN', 'Hanya pengajar sesi');
  end if;
  if v_s.start_at > now() + interval '30 minutes' then perform public.nhw_raise('TOO_EARLY', 'Penilaian dapat diisi saat sesi berlangsung'); end if;
  if not exists (select 1 from public.class_members where class_id = v_s.class_id and user_id = p_learner and status in ('active', 'completed')) then
    perform public.nhw_raise('NOT_MEMBER', 'Peserta bukan anggota kelas');
  end if;
  select level_id into v_level from public.classes where id = v_s.class_id;
  for k, v in select * from jsonb_each(coalesce(p_scores, '{}'::jsonb)) loop
    v_score := nullif(v #>> '{}', '')::int;
    if v_score is null then continue; end if;
    if v_score not between 1 and 4 then perform public.nhw_raise('BAD_INPUT', 'Skor 1–4'); end if;
    if not exists (select 1 from public.level_competencies lc where lc.level_id = v_level and lc.competency_id = k::uuid)
       and not exists (select 1 from public.competencies ch join public.level_competencies lc on lc.competency_id = ch.parent_id
                        where ch.id = k::uuid and lc.level_id = v_level) then
      perform public.nhw_raise('BAD_INPUT', 'Kompetensi tidak ada di rubrik kelas ini');
    end if;
    insert into public.rubric_scores (subject, subject_id, learner_id, class_id, level_id, competency_id, score, scorer_id)
    values ('live', p_session, p_learner, v_s.class_id, v_level, k::uuid, v_score, auth.uid())
    on conflict (subject, subject_id, competency_id, scorer_id) do update set score = excluded.score, scored_at = now();
    n := n + 1;
  end loop;
  perform public.log_audit('LIVE_SCORED', 'sessions', p_session::text, p_learner, jsonb_build_object('items', n));
  return n;
end $$;

-- Kuis → kompetensi berdomain 'pemahaman' pada level kuis (≥90% = 4, ≥75% = 3, ≥50% = 2, lainnya 1)
create or replace function public.quiz_attempts_score_competency()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_level uuid; v_class uuid; v_score int;
begin
  select level_id into v_level from public.quizzes where id = new.quiz_id;
  if v_level is null then return null; end if;
  select m.class_id into v_class from public.class_members m join public.classes c on c.id = m.class_id
   where m.user_id = new.user_id and c.level_id = v_level and m.status in ('active', 'completed')
   order by (m.status = 'active') desc limit 1;
  v_score := case when new.score_pct >= 90 then 4 when new.score_pct >= 75 then 3 when new.score_pct >= 50 then 2 else 1 end;
  insert into public.rubric_scores (subject, subject_id, learner_id, class_id, level_id, competency_id, score, scorer_id)
  select 'quiz', new.id, new.user_id, v_class, v_level, lc.competency_id, v_score, new.user_id
    from public.level_competencies lc join public.competencies c on c.id = lc.competency_id
   where lc.level_id = v_level and c.domain = 'pemahaman'
  on conflict do nothing;
  return null;
end $$;
create trigger quiz_attempts_score_competency after insert on public.quiz_attempts
  for each row execute function public.quiz_attempts_score_competency();

revoke execute on function public.competencies_validate(), public.level_competencies_validate(), public.quiz_attempts_score_competency()
  from public, anon, authenticated;
revoke execute on function public.rpc_score_live(uuid, uuid, jsonb) from public, anon;
grant execute on function public.rpc_score_live(uuid, uuid, jsonb) to authenticated;


-- ===== 0024 memorization =====
-- =============================================================================
-- 0024 Pelacak hafalan & setoran per program (PLAN Silabus Fase 3, gap G5/G6)
--  * memorization_items: surat juz 30, surat pilihan, doa harian (teks doa wajib ditinjau
--    sebelum dianggap final: text_reviewed_at).
--  * memorization_progress: status per peserta × item (belum → proses → lancar → mutqin).
--    Peserta/orang tua hanya boleh menandai "proses"; lancar/mutqin hanya oleh pengajar kelas,
--    musyrif penyupervisi, admin — atau otomatis saat setoran tertaut item berstatus Diterima.
--  * programs.recitation_enabled: saklar setoran per program (null = ikut feature.recitation).
-- =============================================================================

create table public.memorization_items (
  id               uuid primary key default gen_random_uuid(),
  kind             text not null check (kind in ('surah', 'surah_range', 'dua')),
  collection       text not null check (collection in ('juz30', 'pilihan', 'doa')),
  code             text not null unique check (code ~ '^[a-z0-9_.]+$'),
  title            text not null,
  title_ar         text,
  quran_range      jsonb,               -- {"surah":112,"from":1,"to":4} — teks dari quran_ayahs (MSI)
  text_ar          text,                -- doa
  translit         text,
  translation      text,
  source_note      text,                -- sumber hadis/ayat; wajib untuk doa
  topic_id         uuid references public.syllabus_topics (id) on delete restrict,
  segments         public.segment[] not null default '{}',
  sort_order       int not null default 0,
  active           boolean not null default true,
  text_reviewed_by uuid references public.profiles (id),
  text_reviewed_at timestamptz,
  created_at       timestamptz not null default now(),
  constraint dua_has_source check (kind <> 'dua' or source_note is not null),
  constraint surah_has_range check (kind = 'dua' or quran_range is not null)
);
create index on public.memorization_items (collection, sort_order);

create table public.memorization_progress (
  user_id            uuid not null references public.profiles (id) on delete cascade,
  item_id            uuid not null references public.memorization_items (id),
  status             text not null default 'belum' check (status in ('belum', 'proses', 'lancar', 'mutqin')),
  last_submission_id uuid references public.recitation_submissions (id) on delete set null,
  note               text check (note is null or char_length(note) <= 500),
  verified_by        uuid references public.profiles (id),
  verified_at        timestamptz,
  updated_at         timestamptz not null default now(),
  primary key (user_id, item_id),
  constraint verified_status check (status not in ('lancar', 'mutqin') or verified_by is not null)
);

create table public.memorization_log (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  item_id     uuid not null references public.memorization_items (id),
  from_status text not null,
  to_status   text not null,
  changed_by  uuid references public.profiles (id),
  via         text not null default 'manual' check (via in ('manual', 'submission')),
  changed_at  timestamptz not null default now()
);
create index on public.memorization_log (user_id, changed_at desc);

alter table public.assignments add column if not exists memorization_item_id uuid references public.memorization_items (id);
alter table public.recitation_submissions add column if not exists memorization_item_id uuid references public.memorization_items (id);

-- ---------------------------------------------------------------------------
-- Akses: siapa boleh melihat data belajar seorang peserta
-- ---------------------------------------------------------------------------
create or replace function public.can_view_learner(p_learner uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select p_learner = p_user or public.is_guardian_of(p_learner, p_user) or public.is_ops(p_user)
      or exists (select 1 from public.class_members m where m.user_id = p_learner and m.status in ('active', 'completed')
                  and (public.is_class_teacher(m.class_id, p_user) or public.supervises_class(m.class_id, p_user)))
$$;

create or replace function public.can_verify_memorization(p_learner uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_ops(p_user)
      or exists (select 1 from public.class_members m where m.user_id = p_learner and m.status in ('active', 'completed')
                  and (public.is_class_teacher(m.class_id, p_user) or public.supervises_class(m.class_id, p_user)))
$$;

alter table public.memorization_items enable row level security;
alter table public.memorization_progress enable row level security;
alter table public.memorization_log enable row level security;
grant select on public.memorization_items to anon, authenticated;
grant insert, update on public.memorization_items to authenticated;
revoke all on public.memorization_progress, public.memorization_log from anon;
revoke insert, update, delete, truncate on public.memorization_progress, public.memorization_log from authenticated;
grant select on public.memorization_progress, public.memorization_log to authenticated;
create policy mem_items_read on public.memorization_items for select to anon, authenticated using (active or public.is_staff());
create policy mem_items_author on public.memorization_items for all to authenticated
  using (public.has_any_role(array['admin','content_reviewer']::public.app_role[]))
  with check (public.has_any_role(array['admin','content_reviewer']::public.app_role[]));
create policy mem_progress_read on public.memorization_progress for select to authenticated using (public.can_view_learner(user_id));
create policy mem_log_read on public.memorization_log for select to authenticated using (public.can_view_learner(user_id));

-- ---------------------------------------------------------------------------
-- Ubah status hafalan
-- ---------------------------------------------------------------------------
create or replace function public.fn_memorization_apply(p_learner uuid, p_item uuid, p_status text, p_by uuid, p_via text,
                                                         p_submission uuid default null, p_note text default null)
returns text language plpgsql security definer set search_path = public as $$
declare v_cur text;
begin
  select status into v_cur from public.memorization_progress where user_id = p_learner and item_id = p_item for update;
  v_cur := coalesce(v_cur, 'belum');
  if v_cur = p_status and p_submission is null and p_note is null then return v_cur; end if;
  insert into public.memorization_progress (user_id, item_id, status, last_submission_id, note, verified_by, verified_at, updated_at)
  values (p_learner, p_item, p_status, p_submission, p_note,
          case when p_status in ('lancar', 'mutqin') then p_by end, case when p_status in ('lancar', 'mutqin') then now() end, now())
  on conflict (user_id, item_id) do update set
    status = excluded.status,
    last_submission_id = coalesce(excluded.last_submission_id, public.memorization_progress.last_submission_id),
    note = coalesce(excluded.note, public.memorization_progress.note),
    verified_by = excluded.verified_by, verified_at = excluded.verified_at, updated_at = now();
  if v_cur <> p_status then
    insert into public.memorization_log (user_id, item_id, from_status, to_status, changed_by, via)
    values (p_learner, p_item, v_cur, p_status, p_by, p_via);
  end if;
  return p_status;
end $$;

create or replace function public.rpc_set_memorization_status(p_learner uuid, p_item uuid, p_status text, p_note text default null)
returns text language plpgsql security definer set search_path = public as $$
declare v_cur text;
begin
  if p_status not in ('belum', 'proses', 'lancar', 'mutqin') then perform public.nhw_raise('BAD_INPUT', 'Status hafalan tidak valid'); end if;
  if not exists (select 1 from public.memorization_items where id = p_item and active) then
    perform public.nhw_raise('NOT_FOUND', 'Item hafalan tidak ditemukan');
  end if;
  if not public.can_verify_memorization(p_learner) then
    if not public.can_act_for(p_learner) then perform public.nhw_raise('FORBIDDEN', 'Tidak berwenang'); end if;
    select status into v_cur from public.memorization_progress where user_id = p_learner and item_id = p_item;
    if p_status in ('lancar', 'mutqin') or coalesce(v_cur, 'belum') in ('lancar', 'mutqin') then
      perform public.nhw_raise('NEEDS_TEACHER', 'Status lancar/mutqin diberikan pengajar setelah mendengar hafalan');
    end if;
    p_note := null;   -- catatan hanya dari pengajar
  end if;
  return public.fn_memorization_apply(p_learner, p_item, p_status, auth.uid(), 'manual', null, nullif(trim(p_note), ''));
end $$;

-- Setoran bebas untuk satu item hafalan (pemilik draf saja)
create or replace function public.rpc_link_submission_item(p_submission uuid, p_item uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.memorization_items where id = p_item and active) then
    perform public.nhw_raise('NOT_FOUND', 'Item hafalan tidak ditemukan');
  end if;
  update public.recitation_submissions set memorization_item_id = p_item
   where id = p_submission and user_id = auth.uid() and status = 'draft';
  if not found then perform public.nhw_raise('FORBIDDEN', 'Setoran tidak dapat ditautkan'); end if;
  insert into public.memorization_progress (user_id, item_id, status) values (auth.uid(), p_item, 'proses')
  on conflict (user_id, item_id) do nothing;
end $$;

-- Setoran tertaut item yang Diterima → status minimal "lancar"
create or replace function public.recitation_submissions_memorization()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_item uuid; v_cur text;
begin
  if new.status = 'accepted' and old.status is distinct from 'accepted' then
    v_item := coalesce(new.memorization_item_id, (select memorization_item_id from public.assignments where id = new.assignment_id));
    if v_item is not null then
      select status into v_cur from public.memorization_progress where user_id = new.user_id and item_id = v_item;
      perform public.fn_memorization_apply(new.user_id, v_item,
        case when v_cur = 'mutqin' then 'mutqin' else 'lancar' end,
        coalesce(auth.uid(), (select reviewer_id from public.recitation_reviews where submission_id = new.id)), 'submission', new.id, null);
    end if;
  end if;
  return null;
end $$;
create trigger recitation_submissions_memorization after update of status on public.recitation_submissions
  for each row execute function public.recitation_submissions_memorization();

-- ---------------------------------------------------------------------------
-- Saklar setoran per program
-- ---------------------------------------------------------------------------
alter table public.programs add column if not exists recitation_enabled boolean;   -- null = ikut feature.recitation

create or replace function public.recitation_enabled_for(p_class uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select p.recitation_enabled from public.classes c join public.levels l on l.id = c.level_id
                    join public.programs p on p.id = l.program_id where c.id = p_class),
                  public.feature_on('feature.recitation'))
$$;

-- Untuk navigasi/UI: apakah seorang peserta punya kelas aktif yang membuka setoran
create or replace function public.recitation_available_for(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from public.class_members m where m.user_id = p_user and m.status = 'active')
    then exists (select 1 from public.class_members m where m.user_id = p_user and m.status = 'active' and public.recitation_enabled_for(m.class_id))
    else public.feature_on('feature.recitation') end
$$;

do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.rpc_create_assignment(uuid,text,text,timestamptz,uuid,int,boolean)'::regprocedure);
  n := replace(d, 'public.feature_on(''feature.recitation'')', 'public.recitation_enabled_for(p_class)');
  if n = d then raise exception 'patch rpc_create_assignment gagal'; end if;
  execute n;
  d := pg_get_functiondef('public.rpc_create_submission(uuid,uuid)'::regprocedure);
  n := replace(d, 'public.feature_on(''feature.recitation'')', 'public.recitation_enabled_for(p_class)');
  if n = d then raise exception 'patch rpc_create_submission gagal'; end if;
  execute n;
end $$;

-- Topik yang dipakai item hafalan juga tidak boleh dihapus
create or replace function public.syllabus_topics_guard_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.syllabus_topics where parent_id = old.id)
     or exists (select 1 from public.level_session_plan_topics where topic_id = old.id)
     or exists (select 1 from public.class_session_plan_topics where topic_id = old.id)
     or exists (select 1 from public.lesson_topics where topic_id = old.id)
     or exists (select 1 from public.memorization_items where topic_id = old.id) then
    perform public.nhw_raise('IN_USE', 'Topik sudah dipakai di rencana sesi, materi, hafalan, atau punya sub-topik. Nonaktifkan saja');
  end if;
  return old;
end $$;

revoke execute on function public.fn_memorization_apply(uuid, uuid, text, uuid, text, uuid, text),
  public.recitation_submissions_memorization() from public, anon, authenticated;
revoke execute on function public.can_view_learner(uuid, uuid), public.can_verify_memorization(uuid, uuid),
  public.recitation_enabled_for(uuid), public.recitation_available_for(uuid),
  public.rpc_set_memorization_status(uuid, uuid, text, text), public.rpc_link_submission_item(uuid, uuid) from public, anon;
grant execute on function public.can_view_learner(uuid, uuid), public.can_verify_memorization(uuid, uuid),
  public.recitation_enabled_for(uuid), public.recitation_available_for(uuid),
  public.rpc_set_memorization_status(uuid, uuid, text, text), public.rpc_link_submission_item(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Seed: juz 30 (37 surat, dihafal dari An-Nas), surat pilihan, doa harian.
-- Teks doa & sumber WAJIB ditinjau peninjau akhir (text_reviewed_at masih kosong).
-- ---------------------------------------------------------------------------
insert into public.memorization_items (kind, collection, code, title, quran_range, topic_id, sort_order)
select 'surah', 'juz30', 'surah.' || x.s, x.name, jsonb_build_object('surah', x.s, 'from', 1, 'to', x.ayat),
       (select id from public.syllabus_topics where code = 'pai.hafalan.tahfidz.juz_30'), 115 - x.s
  from (values
    (78, 'An-Naba''', 40), (79, 'An-Nazi''at', 46), (80, '''Abasa', 42), (81, 'At-Takwir', 29), (82, 'Al-Infithar', 19),
    (83, 'Al-Muthaffifin', 36), (84, 'Al-Insyiqaq', 25), (85, 'Al-Buruj', 22), (86, 'Ath-Thariq', 17), (87, 'Al-A''la', 19),
    (88, 'Al-Ghasyiyah', 26), (89, 'Al-Fajr', 30), (90, 'Al-Balad', 20), (91, 'Asy-Syams', 15), (92, 'Al-Lail', 21),
    (93, 'Adh-Dhuha', 11), (94, 'Asy-Syarh', 8), (95, 'At-Tin', 8), (96, 'Al-''Alaq', 19), (97, 'Al-Qadr', 5),
    (98, 'Al-Bayyinah', 8), (99, 'Az-Zalzalah', 8), (100, 'Al-''Adiyat', 11), (101, 'Al-Qari''ah', 11), (102, 'At-Takatsur', 8),
    (103, 'Al-''Ashr', 3), (104, 'Al-Humazah', 9), (105, 'Al-Fil', 5), (106, 'Quraisy', 4), (107, 'Al-Ma''un', 7),
    (108, 'Al-Kautsar', 3), (109, 'Al-Kafirun', 6), (110, 'An-Nashr', 3), (111, 'Al-Lahab', 5), (112, 'Al-Ikhlas', 4),
    (113, 'Al-Falaq', 5), (114, 'An-Nas', 6)
  ) as x(s, name, ayat)
on conflict (code) do nothing;

insert into public.memorization_items (kind, collection, code, title, quran_range, topic_id, segments, sort_order)
select x.kind, 'pilihan', x.code, x.title, x.rng::jsonb, (select id from public.syllabus_topics where code = 'pai.hafalan.tahfidz.surat_pilihan'),
       x.seg::public.segment[], x.ord
  from (values
    ('surah', 'surah.1', 'Al-Fatihah', '{"surah":1,"from":1,"to":7}', '{}', 1),
    ('surah_range', 'surah.2.255', 'Ayat Kursi (Al-Baqarah 255)', '{"surah":2,"from":255,"to":255}', '{}', 2),
    ('surah_range', 'surah.2.285', 'Al-Baqarah 285–286', '{"surah":2,"from":285,"to":286}', '{minor,adult}', 3),
    ('surah_range', 'surah.36.1', 'Yasin 1–12', '{"surah":36,"from":1,"to":12}', '{minor,adult}', 4),
    ('surah_range', 'surah.18.1', 'Al-Kahfi 1–10', '{"surah":18,"from":1,"to":10}', '{minor,adult}', 5),
    ('surah', 'surah.67', 'Al-Mulk', '{"surah":67,"from":1,"to":30}', '{minor,adult}', 6)
  ) as x(kind, code, title, rng, seg, ord)
on conflict (code) do nothing;

insert into public.memorization_items (kind, collection, code, title, text_ar, translit, translation, source_note, topic_id, sort_order)
select 'dua', 'doa', x.code, x.title, x.ar, x.tr, x.arti, x.src, (select id from public.syllabus_topics where code = x.topic), x.ord
  from (values
    ('dua.tidur', 'Doa sebelum tidur', 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا', 'bismikallāhumma amūtu wa aḥyā',
     'Dengan nama-Mu ya Allah, aku mati dan aku hidup.', 'HR. Al-Bukhari', 'pai.hafalan.doa.tidur', 1),
    ('dua.bangun', 'Doa bangun tidur', 'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ',
     'al-ḥamdu lillāhil-ladzī aḥyānā ba‘da mā amātanā wa ilaihin-nusyūr',
     'Segala puji bagi Allah yang menghidupkan kami setelah mematikan kami, dan kepada-Nya kami kembali.', 'HR. Al-Bukhari', 'pai.hafalan.doa.tidur', 2),
    ('dua.makan', 'Doa sebelum makan', 'بِسْمِ اللَّهِ', 'bismillāh', 'Dengan nama Allah. (Bila lupa di awal: bismillāhi awwalahu wa ākhirahu.)',
     'HR. Abu Dawud & At-Tirmidzi', 'pai.hafalan.doa.makan', 3),
    ('dua.selesai_makan', 'Doa sesudah makan', 'الْحَمْدُ لِلَّهِ الَّذِي أَطْعَمَنِي هَذَا وَرَزَقَنِيهِ مِنْ غَيْرِ حَوْلٍ مِنِّي وَلَا قُوَّةٍ',
     'al-ḥamdu lillāhil-ladzī aṭ‘amanī hādzā wa razaqanīhi min ghairi ḥaulin minnī wa lā quwwah',
     'Segala puji bagi Allah yang memberiku makanan ini dan merezekikannya tanpa daya dan kekuatan dariku.', 'HR. Abu Dawud, At-Tirmidzi & Ibnu Majah', 'pai.hafalan.doa.makan', 4),
    ('dua.masuk_wc', 'Doa masuk kamar mandi', 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْخُبُثِ وَالْخَبَائِثِ', 'allāhumma innī a‘ūdzu bika minal-khubutsi wal-khabā''its',
     'Ya Allah, aku berlindung kepada-Mu dari setan laki-laki dan setan perempuan.', 'HR. Al-Bukhari & Muslim', 'pai.hafalan.doa.wc', 5),
    ('dua.keluar_wc', 'Doa keluar kamar mandi', 'غُفْرَانَكَ', 'ghufrānaka', 'Aku memohon ampunan-Mu.', 'HR. Abu Dawud & At-Tirmidzi', 'pai.hafalan.doa.wc', 6),
    ('dua.masuk_masjid', 'Doa masuk masjid', 'اللَّهُمَّ افْتَحْ لِي أَبْوَابَ رَحْمَتِكَ', 'allāhummaftaḥ lī abwāba raḥmatik',
     'Ya Allah, bukakanlah untukku pintu-pintu rahmat-Mu.', 'HR. Muslim', 'pai.hafalan.doa.masjid', 7),
    ('dua.keluar_masjid', 'Doa keluar masjid', 'اللَّهُمَّ إِنِّي أَسْأَلُكَ مِنْ فَضْلِكَ', 'allāhumma innī as''aluka min faḍlik',
     'Ya Allah, aku memohon karunia-Mu.', 'HR. Muslim', 'pai.hafalan.doa.masjid', 8),
    ('dua.keluar_rumah', 'Doa keluar rumah', 'بِسْمِ اللَّهِ تَوَكَّلْتُ عَلَى اللَّهِ، لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
     'bismillāhi tawakkaltu ‘alallāh, lā ḥaula wa lā quwwata illā billāh',
     'Dengan nama Allah, aku bertawakal kepada Allah; tiada daya dan kekuatan kecuali dengan Allah.', 'HR. Abu Dawud & At-Tirmidzi', 'pai.hafalan.doa.rumah', 9),
    ('dua.masuk_rumah', 'Doa masuk rumah', 'بِسْمِ اللَّهِ وَلَجْنَا، وَبِسْمِ اللَّهِ خَرَجْنَا، وَعَلَى اللَّهِ رَبِّنَا تَوَكَّلْنَا',
     'bismillāhi walajnā, wa bismillāhi kharajnā, wa ‘alallāhi rabbinā tawakkalnā',
     'Dengan nama Allah kami masuk, dengan nama Allah kami keluar, dan kepada Allah Tuhan kami, kami bertawakal.', 'HR. Abu Dawud', 'pai.hafalan.doa.rumah', 10),
    ('dua.kendaraan', 'Doa naik kendaraan', 'سُبْحَانَ الَّذِي سَخَّرَ لَنَا هَذَا وَمَا كُنَّا لَهُ مُقْرِنِينَ وَإِنَّا إِلَى رَبِّنَا لَمُنْقَلِبُونَ',
     'subḥānal-ladzī sakhkhara lanā hādzā wa mā kunnā lahū muqrinīn, wa innā ilā rabbinā lamunqalibūn',
     'Mahasuci Allah yang menundukkan ini bagi kami padahal kami sebelumnya tidak mampu menguasainya, dan sungguh kami akan kembali kepada Tuhan kami.',
     'QS. Az-Zukhruf 13–14; dibaca Nabi ﷺ saat berkendara (HR. Muslim)', 'pai.hafalan.doa.kendaraan', 11),
    ('dua.orang_tua', 'Doa untuk kedua orang tua', 'رَبِّ اغْفِرْ لِي وَلِوَالِدَيَّ وَارْحَمْهُمَا كَمَا رَبَّيَانِي صَغِيرًا',
     'rabbighfir lī wa liwālidayya warḥamhumā kamā rabbayānī ṣaghīrā',
     'Ya Tuhanku, ampunilah aku dan kedua orang tuaku, dan sayangilah keduanya sebagaimana mereka mendidikku waktu kecil.',
     'Gabungan QS. Nuh 28 & QS. Al-Isra'' 24', 'pai.hafalan.doa.orang_tua', 12)
  ) as x(code, title, ar, tr, arti, src, topic, ord)
on conflict (code) do nothing;


-- ===== 0025 syllabus_reports =====
-- =============================================================================
-- 0025 Cakupan silabus & laporan (PLAN Silabus Fase 1 coverage, Fase 4 remaja, Fase 6)
--  * rpc_syllabus_coverage: per topik → rencana sesi, materi (terbit/total), kuis, item hafalan.
--  * rpc_class_syllabus_progress: topik terjadwal vs terlaksana per kelas (admin).
--  * rpc_learner_weekly_report: sesi, topik yang dibahas, nilai, dan kenaikan status hafalan.
--  * svc_enqueue_guardian_weekly: ringkasan mingguan ke orang tua lewat outbox notifikasi.
--  * Remaja mengikuti kurikulum standar dewasa (keputusan PLAN §5 no. 5), diatur kebijakan.
-- =============================================================================

insert into public.policy_settings (key, value, description) values
  ('curriculum.minor_follows_adult', 'true', 'Kelas remaja boleh memakai kurikulum standar dewasa (kedalaman disesuaikan pengajar)'),
  ('report.guardian_weekly_dow', '0', 'Hari kirim ringkasan mingguan orang tua (0 = Minggu, zona Asia/Jakarta)')
on conflict (key) do nothing;

create or replace function public.classes_level_segment()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_seg public.segment;
begin
  select segment into v_seg from public.levels where id = new.level_id;
  if v_seg is not null and new.format = 'group' and v_seg <> new.segment
     and not (v_seg = 'adult' and new.segment = 'minor' and coalesce((public.setting('curriculum.minor_follows_adult'))::boolean, false)) then
    perform public.nhw_raise('SEGMENT_MISMATCH', 'Kurikulum ini untuk segmen ' || public.segment_label(v_seg));
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Cakupan silabus per topik (tim kurikulum)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_syllabus_coverage(p_program uuid default null, p_segment public.segment default null)
returns table (
  topic_id uuid, parent_id uuid, code text, title text, node_type text, segments public.segment[], depth_note jsonb,
  sort_order int, active boolean, plans int, levels_planned text[], lessons_total int, lessons_published int, quizzes int, memorization int
) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff() then perform public.nhw_raise('FORBIDDEN', 'Hanya staf'); end if;
  return query
  with lv as (
    select l.id, l.title, l.number, l.track from public.levels l
     where l.status <> 'archived' and (p_program is null or l.program_id = p_program)
       and (p_segment is null or l.segment is null or l.segment = p_segment
            or (p_segment = 'minor' and l.segment = 'adult' and coalesce((public.setting('curriculum.minor_follows_adult'))::boolean, false)))
  ), pl as (
    select pt.topic_id, count(*)::int as n, array_agg(distinct case when lv.track = 'standard' then lv.title else 'Level ' || lv.number end) as lvls
      from public.level_session_plan_topics pt
      join public.level_session_plans p on p.id = pt.plan_id
      join lv on lv.id = p.level_id
     group by pt.topic_id
  ), ls as (
    select lt.topic_id, count(*)::int as total, count(*) filter (where l.status = 'published')::int as published,
           count(*) filter (where l.quiz_id is not null)::int as quizzes
      from public.lesson_topics lt
      join public.lessons l on l.id = lt.lesson_id and l.status <> 'archived'
      join public.modules m on m.id = l.module_id
      join lv on lv.id = m.level_id
     group by lt.topic_id
  ), mi as (
    select i.topic_id, count(*)::int as n from public.memorization_items i where i.active and i.topic_id is not null group by i.topic_id
  )
  select t.id, t.parent_id, t.code, t.title, t.node_type, t.segments, t.depth_note, t.sort_order, t.active,
         coalesce(pl.n, 0), coalesce(pl.lvls, '{}'), coalesce(ls.total, 0), coalesce(ls.published, 0), coalesce(ls.quizzes, 0), coalesce(mi.n, 0)
    from public.syllabus_topics t
    left join pl on pl.topic_id = t.id
    left join ls on ls.topic_id = t.id
    left join mi on mi.topic_id = t.id
   where p_segment is null or cardinality(t.segments) = 0 or p_segment = any(t.segments)
   order by t.code;
end $$;

-- ---------------------------------------------------------------------------
-- Topik terjadwal vs terlaksana per kelas (sesi selesai = terlaksana)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_class_syllabus_progress(p_class uuid default null)
returns table (class_id uuid, class_title text, status text, sessions_done int, sessions_total int,
               topics_planned int, topics_done int, done_titles text[], next_titles text[])
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_ops() or (p_class is not null and (public.is_class_teacher(p_class) or public.supervises_class(p_class)))) then
    perform public.nhw_raise('FORBIDDEN', 'Tidak berwenang');
  end if;
  return query
  with k as (
    select c.id, c.title, c.status::text as st from public.classes c
     where (p_class is null and c.status in ('confirmed', 'running')) or c.id = p_class
  ), sp as (
    select k.id as cid, p.seq, t.id as tid, t.title as ttitle,
           exists (select 1 from public.sessions s where s.class_id = k.id and s.seq = p.seq and s.status = 'completed') as done
      from k join public.class_session_plans p on p.class_id = k.id
      join public.class_session_plan_topics pt on pt.plan_id = p.id
      join public.syllabus_topics t on t.id = pt.topic_id
  )
  select k.id, k.title, k.st,
         (select count(*)::int from public.sessions s where s.class_id = k.id and s.status = 'completed'),
         (select count(*)::int from public.sessions s where s.class_id = k.id and s.status <> 'cancelled'),
         (select count(distinct sp.tid)::int from sp where sp.cid = k.id),
         (select count(distinct sp.tid)::int from sp where sp.cid = k.id and sp.done),
         coalesce((select array_agg(distinct sp.ttitle) from sp where sp.cid = k.id and sp.done), '{}'),
         coalesce((select array_agg(x.ttitle) from (select distinct on (sp.tid) sp.ttitle, sp.seq from sp
                    where sp.cid = k.id and not sp.done
                      and not exists (select 1 from sp d where d.cid = k.id and d.tid = sp.tid and d.done)
                    order by sp.tid, sp.seq) x), '{}')
    from k
   order by k.title;
end $$;

-- ---------------------------------------------------------------------------
-- Laporan mingguan seorang peserta (orang tua, peserta, pengajar, admin)
-- ---------------------------------------------------------------------------
create or replace function public.fn_learner_weekly_report(p_learner uuid, p_from date default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_from timestamptz := coalesce(p_from::timestamptz, now() - interval '7 days');
  v_to timestamptz := coalesce(p_from::timestamptz + interval '7 days', now());
  v_sessions jsonb; v_mem jsonb; v_totals jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
           'session_id', s.id, 'class_id', c.id, 'class_title', c.title, 'seq', s.seq, 'start_at', s.start_at, 'status', s.status,
           'plan_title', p.title, 'attendance', a.status, 'score', a.score, 'teacher_note', a.teacher_note,
           'topics', coalesce((select jsonb_agg(t.title order by t.code) from public.class_session_plan_topics pt
                                 join public.syllabus_topics t on t.id = pt.topic_id where pt.plan_id = p.id), '[]'::jsonb))
           order by s.start_at), '[]'::jsonb)
    into v_sessions
    from public.class_members m
    join public.classes c on c.id = m.class_id
    join public.sessions s on s.class_id = c.id and s.status <> 'cancelled' and s.start_at >= v_from and s.start_at < v_to and s.start_at <= now()
    left join public.class_session_plans p on p.class_id = c.id and p.seq = s.seq
    left join public.attendance a on a.session_id = s.id and a.user_id = p_learner
   where m.user_id = p_learner and m.status in ('active', 'completed');

  select coalesce(jsonb_agg(jsonb_build_object('item', i.title, 'collection', i.collection, 'from', g.from_status, 'to', g.to_status, 'at', g.changed_at)
           order by g.changed_at), '[]'::jsonb)
    into v_mem
    from public.memorization_log g join public.memorization_items i on i.id = g.item_id
   where g.user_id = p_learner and g.changed_at >= v_from and g.changed_at < v_to
     and array_position(array['belum','proses','lancar','mutqin'], g.to_status) > array_position(array['belum','proses','lancar','mutqin'], g.from_status);

  select jsonb_object_agg(x.collection, jsonb_build_object('total', x.total, 'lancar', x.lancar))
    into v_totals
    from (select i.collection, count(*)::int as total,
                 count(*) filter (where mp.status in ('lancar', 'mutqin'))::int as lancar
            from public.memorization_items i
            left join public.memorization_progress mp on mp.item_id = i.id and mp.user_id = p_learner
           where i.active and (cardinality(i.segments) = 0 or public.learner_segment(p_learner) = any(i.segments)
                               or (public.learner_segment(p_learner) = 'minor' and 'adult' = any(i.segments)))
           group by i.collection) x;

  return jsonb_build_object('from', v_from, 'to', v_to, 'sessions', v_sessions, 'memorization', v_mem,
                            'memorization_totals', coalesce(v_totals, '{}'::jsonb));
end $$;

create or replace function public.rpc_learner_weekly_report(p_learner uuid, p_from date default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view_learner(p_learner) then perform public.nhw_raise('FORBIDDEN', 'Tidak berwenang'); end if;
  return public.fn_learner_weekly_report(p_learner, p_from);
end $$;

-- ---------------------------------------------------------------------------
-- Outbox ringkasan mingguan orang tua (dipanggil cron harian; hanya jalan di hari yang ditetapkan)
-- ---------------------------------------------------------------------------
create or replace function public.svc_enqueue_guardian_weekly(p_force boolean default false)
returns int language plpgsql security definer set search_path = public as $$
declare
  g record; r jsonb; n int := 0;
  v_week text := to_char(now() at time zone 'Asia/Jakarta', 'IYYY-IW');
begin
  if not p_force and extract(dow from now() at time zone 'Asia/Jakarta')::int
       <> coalesce((public.setting('report.guardian_weekly_dow'))::int, 0) then
    return 0;
  end if;
  for g in
    select gl.guardian_user_id, gl.minor_user_id, p.full_name
      from public.guardian_links gl join public.profiles p on p.id = gl.minor_user_id
     where gl.status = 'active' and gl.guardian_user_id is not null
       and exists (select 1 from public.class_members m where m.user_id = gl.minor_user_id and m.status = 'active')
  loop
    r := public.fn_learner_weekly_report(g.minor_user_id, null);
    insert into public.notifications (user_id, channel, template, payload, dedupe_key)
    values (g.guardian_user_id, 'email', 'guardian_weekly',
            jsonb_build_object('child_id', g.minor_user_id, 'child_name', g.full_name,
              'sessions', jsonb_array_length(r->'sessions'),
              'attended', (select count(*) from jsonb_array_elements(r->'sessions') x where x->>'attendance' in ('present', 'late')),
              'topics', (select coalesce(jsonb_agg(distinct t), '[]'::jsonb) from jsonb_array_elements(r->'sessions') x, jsonb_array_elements_text(x->'topics') t),
              'memorization_up', jsonb_array_length(r->'memorization'),
              'memorization_totals', r->'memorization_totals'),
            'weekly:' || v_week || ':' || g.guardian_user_id || ':' || g.minor_user_id)
    on conflict (dedupe_key) do nothing;
    n := n + 1;
  end loop;
  return n;
end $$;

revoke execute on function public.svc_enqueue_guardian_weekly(boolean), public.fn_learner_weekly_report(uuid, date) from public, anon, authenticated;
grant execute on function public.svc_enqueue_guardian_weekly(boolean) to service_role;
revoke execute on function public.rpc_syllabus_coverage(uuid, public.segment), public.rpc_class_syllabus_progress(uuid),
  public.rpc_learner_weekly_report(uuid, date) from public, anon;
grant execute on function public.rpc_syllabus_coverage(uuid, public.segment), public.rpc_class_syllabus_progress(uuid),
  public.rpc_learner_weekly_report(uuid, date) to authenticated;


-- ===== seed.sql — PAI berjenjang & bank soal =====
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

-- Rubrik kurikulum standar — hanya untuk level yang belum punya rubrik sama sekali (tidak menimpa atur-an admin)
insert into public.level_competencies (level_id, competency_id, required, min_score, sort_order)
select l.id, c.id, x.required, x.min_score, x.ord
  from (values
    ('tahsin', 10, 'huruf_harakat', true, 2, 1), ('tahsin', 10, 'makharij', false, 2, 2),
    ('tahsin', 11, 'makharij', true, 3, 1), ('tahsin', 11, 'huruf_harakat', true, 3, 2), ('tahsin', 11, 'tajwid', true, 3, 3), ('tahsin', 11, 'mad', true, 3, 4),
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

insert into public.modules (level_id, title, sort_order, status)
select l.id, 'Kuis pemahaman', 90, 'draft'
  from public.levels l join public.programs pr on pr.id = l.program_id and pr.slug = 'pai'
 where l.number in (select distinct num from _qb)
   and not exists (select 1 from public.modules m where m.level_id = l.id and m.title = 'Kuis pemahaman');

insert into public.quizzes (level_id, title, pass_pct)
select l.id, 'Kuis pemahaman — ' || l.title, 70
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


commit;
