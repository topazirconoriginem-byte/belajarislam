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
