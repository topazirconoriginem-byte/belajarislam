-- =============================================================================
-- 0022 Taksonomi silabus (docs/PLAN_Silabus_Mengajar.md Fase 1, gap G1)
--  * syllabus_topics: pohon pilar → komponen → subkomponen → topik, lintas level & program.
--    Topik yang sama bisa diajarkan di beberapa segmen dengan kedalaman berbeda (depth_note).
--  * Tautan topik ke rencana sesi level, rencana sesi kelas (disalin saat kelas dibuat), dan materi.
--  * Topik yang sudah dipakai tidak bisa dihapus (nonaktifkan saja).
--  * Seed pohon dari silabus mengajar dengan perbaikan §2.3: "Ulumul Qur'an-Hadits" → "Qur'an & hadits
--    tematik"; ulul azmi & bulan hijriyah → Kisah nabi & sejarah; niat shalat fardhu → fiqh shalat.
-- =============================================================================

create table public.syllabus_topics (
  id          uuid primary key default gen_random_uuid(),
  parent_id   uuid references public.syllabus_topics (id) on delete restrict,
  code        text not null unique check (code ~ '^[a-z0-9_]+(\.[a-z0-9_]+)*$'),
  title       text not null check (char_length(title) between 2 and 120),
  summary     text,
  node_type   text not null check (node_type in ('pillar', 'component', 'subcomponent', 'topic')),
  segments    public.segment[] not null default '{}',   -- kosong = semua segmen
  depth_note  jsonb not null default '{}'::jsonb,       -- {"child":"…","minor":"…","adult":"…"}
  sort_order  int not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint syllabus_root_is_pillar check ((node_type = 'pillar') = (parent_id is null))
);
create index on public.syllabus_topics (parent_id, sort_order);
create trigger syllabus_topics_touch before update on public.syllabus_topics for each row execute function public.touch_updated_at();

create table public.level_session_plan_topics (
  plan_id  uuid not null references public.level_session_plans (id) on delete cascade,
  topic_id uuid not null references public.syllabus_topics (id) on delete restrict,
  primary key (plan_id, topic_id)
);
create table public.class_session_plan_topics (
  plan_id  uuid not null references public.class_session_plans (id) on delete cascade,
  topic_id uuid not null references public.syllabus_topics (id) on delete restrict,
  primary key (plan_id, topic_id)
);
create table public.lesson_topics (
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  topic_id  uuid not null references public.syllabus_topics (id) on delete restrict,
  primary key (lesson_id, topic_id)
);
create index on public.level_session_plan_topics (topic_id);
create index on public.class_session_plan_topics (topic_id);
create index on public.lesson_topics (topic_id);

-- Hanya topik daun yang ditautkan ke rencana sesi/materi; struktur induk tetap konsisten.
create or replace function public.syllabus_topics_validate()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_parent public.syllabus_topics;
begin
  if new.parent_id is not null then
    select * into v_parent from public.syllabus_topics where id = new.parent_id;
    if v_parent.node_type = 'topic' then perform public.nhw_raise('BAD_INPUT', 'Topik tidak bisa punya anak; pilih komponen sebagai induk'); end if;
    if new.node_type = 'pillar' then perform public.nhw_raise('BAD_INPUT', 'Pilar tidak punya induk'); end if;
    if tg_op = 'UPDATE' and new.parent_id = new.id then perform public.nhw_raise('BAD_INPUT', 'Induk tidak valid'); end if;
  end if;
  return new;
end $$;
create trigger syllabus_topics_validate before insert or update of parent_id, node_type on public.syllabus_topics
  for each row execute function public.syllabus_topics_validate();

-- Pesan ramah sebelum FK restrict menolak
create or replace function public.syllabus_topics_guard_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.syllabus_topics where parent_id = old.id)
     or exists (select 1 from public.level_session_plan_topics where topic_id = old.id)
     or exists (select 1 from public.class_session_plan_topics where topic_id = old.id)
     or exists (select 1 from public.lesson_topics where topic_id = old.id) then
    perform public.nhw_raise('IN_USE', 'Topik sudah dipakai di rencana sesi, materi, atau punya sub-topik. Nonaktifkan saja');
  end if;
  return old;
end $$;
create trigger syllabus_topics_guard_delete before delete on public.syllabus_topics
  for each row execute function public.syllabus_topics_guard_delete();

-- ---------------------------------------------------------------------------
-- RLS: silabus bersifat publik (dipakai halaman /program & beranda); tulis hanya tim kurikulum.
-- ---------------------------------------------------------------------------
alter table public.syllabus_topics enable row level security;
alter table public.level_session_plan_topics enable row level security;
alter table public.class_session_plan_topics enable row level security;
alter table public.lesson_topics enable row level security;
revoke all on public.level_session_plan_topics, public.class_session_plan_topics, public.lesson_topics from anon;
revoke insert, update, delete, truncate on public.level_session_plan_topics, public.class_session_plan_topics, public.lesson_topics from authenticated;
grant select on public.syllabus_topics to anon, authenticated;
grant insert, update, delete on public.syllabus_topics to authenticated;
grant select on public.level_session_plan_topics, public.class_session_plan_topics, public.lesson_topics to authenticated;

create policy syllabus_read on public.syllabus_topics for select to anon, authenticated using (active or public.is_staff());
create policy syllabus_author on public.syllabus_topics for all to authenticated
  using (public.has_any_role(array['admin','content_reviewer']::public.app_role[]))
  with check (public.has_any_role(array['admin','content_reviewer']::public.app_role[]));
create policy lspt_read on public.level_session_plan_topics for select to authenticated using (public.is_staff());
create policy cspt_read on public.class_session_plan_topics for select to authenticated using (
  exists (select 1 from public.class_session_plans p where p.id = plan_id
          and (public.is_ops() or public.is_class_teacher(p.class_id) or public.supervises_class(p.class_id))));
create policy lesson_topics_read on public.lesson_topics for select to authenticated using (true);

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
