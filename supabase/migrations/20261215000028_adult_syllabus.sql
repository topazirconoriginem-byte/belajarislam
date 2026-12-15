-- =============================================================================
-- 0028 Silabus dewasa (docs/SILABUS_Dewasa.md)
--  1. levels.outcomes: capaian & kriteria lulus per bidang ("8 dari 10", praktik, target hafalan).
--  2. level_outcome_checks: hasil uji capaian langsung (talaqqi) tanpa rekaman; hasil TERBARU yang berlaku.
--  3. Pengajuan kelulusan dari uji capaian → persetujuan musyrif (jalur level_exams yang sama).
--     Level yang punya capaian hanya lulus bila semua capaiannya lulus.
--  4. Kelas privat ikut menyalin rencana sesi level; nomor sesi yang batal dipakai lagi.
--  5. Topik silabus: tambah topik baru, nonaktifkan topik yang tidak diajarkan.
-- Level & rencana sesinya ada di supabase/seed.sql.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Capaian level
--    [{"key","title","outcome","method":"count|target","total":10,"min":8,"practice":false}]
-- ---------------------------------------------------------------------------
create or replace function public.level_outcomes_valid(p jsonb)
returns boolean language plpgsql immutable set search_path = public as $$
declare o jsonb; keys text[] := '{}';
begin
  if jsonb_typeof(p) is distinct from 'array' then return false; end if;
  for o in select * from jsonb_array_elements(p) loop
    if coalesce(o->>'key', '') !~ '^[a-z0-9_]{1,40}$' or (o->>'key') = any (keys) then return false; end if;
    keys := keys || (o->>'key');
    if coalesce(trim(o->>'title'), '') = '' or coalesce(trim(o->>'outcome'), '') = '' then return false; end if;
    if jsonb_typeof(o->'practice') is distinct from 'boolean' then return false; end if;
    if o->>'method' = 'count' then
      if coalesce(o->>'total', '') !~ '^\d{1,3}$' or coalesce(o->>'min', '') !~ '^\d{1,3}$' then return false; end if;
      if (o->>'total')::int not between 1 and 100 or (o->>'min')::int not between 1 and (o->>'total')::int then return false; end if;
    elsif o->>'method' is distinct from 'target' then return false;
    end if;
  end loop;
  return true;
end $$;

alter table public.levels add column if not exists outcomes jsonb not null default '[]'::jsonb;
alter table public.levels add constraint levels_outcomes check (public.level_outcomes_valid(outcomes));

-- ---------------------------------------------------------------------------
-- 2. Uji capaian
-- ---------------------------------------------------------------------------
create table public.level_outcome_checks (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.classes (id) on delete cascade,
  level_id    uuid not null references public.levels (id),
  learner_id  uuid not null references public.profiles (id) on delete cascade,
  outcome_key text not null,
  correct     int,
  total       int,
  ok          boolean,          -- praktik tepat / target tercapai
  passed      boolean not null,
  note        text check (note is null or char_length(note) <= 1000),
  assessed_by uuid not null references public.profiles (id),
  assessed_at timestamptz not null default clock_timestamp()
);
create index level_outcome_checks_latest on public.level_outcome_checks (class_id, learner_id, outcome_key, assessed_at desc);
alter table public.level_outcome_checks enable row level security;
revoke all on public.level_outcome_checks from anon;
revoke insert, update, delete, truncate on public.level_outcome_checks from authenticated;
grant select on public.level_outcome_checks to authenticated;
create policy outcome_checks_read on public.level_outcome_checks for select to authenticated using (
  learner_id = auth.uid() or public.is_guardian_of(learner_id) or public.is_class_teacher(class_id)
  or public.supervises_class(class_id) or public.is_ops());

-- Semua capaian level lulus? null = level tidak punya capaian.
create or replace function public.fn_outcomes_passed(p_class uuid, p_learner uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select bool_and(coalesce((select k.passed from public.level_outcome_checks k
                             where k.class_id = p_class and k.learner_id = p_learner and k.level_id = l.id and k.outcome_key = o->>'key'
                             order by k.assessed_at desc limit 1), false))
    from public.classes c join public.levels l on l.id = c.level_id
    cross join lateral jsonb_array_elements(l.outcomes) o
   where c.id = p_class
$$;

create or replace function public.rpc_outcome_status(p_class uuid, p_learner uuid)
returns table (key text, title text, outcome text, method text, total int, min_correct int, practice boolean,
               correct int, ok boolean, passed boolean, note text, assessed_at timestamptz, attempts int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (p_learner = auth.uid() or public.is_guardian_of(p_learner) or public.is_class_teacher(p_class)
          or public.supervises_class(p_class) or public.is_ops()) then
    perform public.nhw_raise('FORBIDDEN', 'Tidak berwenang');
  end if;
  return query
  select o.v->>'key', o.v->>'title', o.v->>'outcome', o.v->>'method', (o.v->>'total')::int, (o.v->>'min')::int, (o.v->>'practice')::boolean,
         k.correct, k.ok, k.passed, k.note, k.assessed_at,
         (select count(*)::int from public.level_outcome_checks n
           where n.class_id = p_class and n.learner_id = p_learner and n.level_id = l.id and n.outcome_key = o.v->>'key')
    from public.classes c join public.levels l on l.id = c.level_id
    cross join lateral jsonb_array_elements(l.outcomes) with ordinality o(v, ord)
    left join lateral (select * from public.level_outcome_checks x
                        where x.class_id = p_class and x.learner_id = p_learner and x.level_id = l.id and x.outcome_key = o.v->>'key'
                        order by x.assessed_at desc limit 1) k on true
   where c.id = p_class
   order by o.ord;
end $$;

create or replace function public.rpc_record_outcome_check(
  p_class uuid, p_learner uuid, p_key text, p_correct int default null, p_ok boolean default null, p_note text default null
) returns boolean language plpgsql security definer set search_path = public as $$
declare v_level uuid; o jsonb; v_pass boolean;
begin
  if not (public.is_class_teacher(p_class) or public.supervises_class(p_class)) then
    perform public.nhw_raise('FORBIDDEN', 'Hanya pengajar kelas');
  end if;
  if not exists (select 1 from public.class_members where class_id = p_class and user_id = p_learner and status = 'active') then
    perform public.nhw_raise('NOT_MEMBER', 'Peserta bukan anggota aktif kelas');
  end if;
  if exists (select 1 from public.level_exams where class_id = p_class and learner_id = p_learner and status in ('scored', 'approved')) then
    perform public.nhw_raise('LOCKED', 'Kelulusan sudah diajukan; hasil uji tidak dapat diubah');
  end if;
  select l.id, x.v into v_level, o
    from public.classes c join public.levels l on l.id = c.level_id
    cross join lateral jsonb_array_elements(l.outcomes) x(v)
   where c.id = p_class and x.v->>'key' = p_key;
  if o is null then perform public.nhw_raise('NOT_FOUND', 'Capaian tidak ada di level kelas ini'); end if;

  if o->>'method' = 'count' then
    if p_correct is null or p_correct not between 0 and (o->>'total')::int then
      perform public.nhw_raise('BAD_INPUT', 'Isi jumlah benar 0–' || (o->>'total'));
    end if;
    if (o->>'practice')::boolean and p_ok is null then perform public.nhw_raise('BAD_INPUT', 'Isi hasil praktik'); end if;
    v_pass := p_correct >= (o->>'min')::int and (not (o->>'practice')::boolean or p_ok);
  else
    if p_ok is null then perform public.nhw_raise('BAD_INPUT', 'Isi apakah target tercapai'); end if;
    p_correct := null;
    v_pass := p_ok;
  end if;

  insert into public.level_outcome_checks (class_id, level_id, learner_id, outcome_key, correct, total, ok, passed, note, assessed_by)
  values (p_class, v_level, p_learner, p_key, p_correct, (o->>'total')::int,
          case when o->>'method' = 'target' or (o->>'practice')::boolean then p_ok end, v_pass, nullif(trim(p_note), ''), auth.uid());
  perform public.log_audit('OUTCOME_CHECKED', 'classes', p_class::text, p_learner, jsonb_build_object('key', p_key, 'correct', p_correct, 'passed', v_pass));
  return v_pass;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Ajukan kelulusan → antrean persetujuan musyrif
-- ---------------------------------------------------------------------------
create or replace function public.rpc_submit_level_completion(p_class uuid, p_learner uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.is_class_teacher(p_class) then perform public.nhw_raise('FORBIDDEN', 'Hanya pengajar kelas'); end if;
  perform pg_advisory_xact_lock(hashtext('level_completion:' || p_class::text || p_learner::text));
  if not exists (select 1 from public.class_members where class_id = p_class and user_id = p_learner and status = 'active') then
    perform public.nhw_raise('NOT_MEMBER', 'Peserta bukan anggota aktif kelas');
  end if;
  if exists (select 1 from public.level_exams where class_id = p_class and learner_id = p_learner and status in ('scored', 'approved')) then
    perform public.nhw_raise('STATE', 'Kelulusan peserta ini sudah diajukan');
  end if;
  if not coalesce(public.fn_outcomes_passed(p_class, p_learner), false) then
    perform public.nhw_raise('INCOMPLETE', 'Semua capaian harus lulus sebelum diajukan');
  end if;
  insert into public.level_exams (class_id, learner_id, level_id, attempt, status, scored_by, scored_at)
  select p_class, p_learner, c.level_id,
         (select coalesce(max(attempt), 0) + 1 from public.level_exams where class_id = p_class and learner_id = p_learner),
         'scored', auth.uid(), now()
    from public.classes c where c.id = p_class
  returning id into v_id;
  perform public.log_audit('LEVEL_COMPLETION_SUBMITTED', 'level_exams', v_id::text, p_learner, jsonb_build_object('class_id', p_class));
  return v_id;
end $$;

do $$
declare d text; n text;
begin
  d := replace(pg_get_functiondef('public.rpc_decide_level_exam(uuid,boolean,text,timestamptz)'::regprocedure), E'\r\n', E'\n');
  -- Level bercapaian: semua capaian wajib lulus; skor rekaman hanya dicek bila ujiannya memakai rekaman
  n := replace(d, '  v_passed := p_approve',
'  if public.fn_outcomes_passed(v_e.class_id, v_e.learner_id) is not null then
    v_exam_ok := public.fn_outcomes_passed(v_e.class_id, v_e.learner_id) and (v_e.submission_id is null or coalesce(v_exam_ok, false));
  end if;

  v_passed := p_approve');
  if n = d then raise exception 'patch rpc_decide_level_exam (capaian) gagal'; end if;
  d := n;
  n := replace(d, '''Level '' || l.number || '' — '' || l.title',
                  'case when l.track = ''standard'' then l.title else ''Level '' || l.number || '' — '' || l.title end');
  if n = d then raise exception 'patch rpc_decide_level_exam (judul) gagal'; end if;
  execute n;
end $$;

revoke execute on function public.fn_outcomes_passed(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.rpc_outcome_status(uuid, uuid), public.rpc_record_outcome_check(uuid, uuid, text, int, boolean, text),
  public.rpc_submit_level_completion(uuid, uuid) from public, anon;
grant execute on function public.rpc_outcome_status(uuid, uuid), public.rpc_record_outcome_check(uuid, uuid, text, int, boolean, text),
  public.rpc_submit_level_completion(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Privat memakai rencana sesi level
-- ---------------------------------------------------------------------------
create or replace function public.classes_copy_plans()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.fn_copy_level_session_plans(new.id);
  return null;
end $$;

-- Booking privat yang batal tidak boleh melewatkan materi: pakai nomor kosong terkecil.
create or replace function public.sessions_assign_seq()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.seq is null then
    perform pg_advisory_xact_lock(hashtext('sessions_seq:' || new.class_id::text));
    if exists (select 1 from public.classes where id = new.class_id and format = 'private' and session_count is null) then
      select min(g) into new.seq
        from generate_series(1, (select count(*)::int + 1 from public.sessions where class_id = new.class_id and status <> 'cancelled')) g
       where not exists (select 1 from public.sessions s where s.class_id = new.class_id and s.seq = g and s.status <> 'cancelled');
    else
      select coalesce(max(seq), 0) + 1 into new.seq from public.sessions where class_id = new.class_id;
    end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Topik silabus
-- ---------------------------------------------------------------------------
insert into public.syllabus_topics (parent_id, code, title, node_type, segments, sort_order)
select p.id, x.parent || '.' || x.slug, x.title, 'topic', '{minor,adult}', x.ord
  from (values
    ('pai.fiqh.muamalah', 'halal_haram', 'Prinsip halal-haram', 0),
    ('pai.hafalan.doa', 'setelah_shalat', 'Doa sesudah shalat', 8),
    ('pai.hafalan.doa', 'perlindungan', 'Doa perlindungan & keselamatan', 9),
    ('pai.hafalan.doa', 'dzikir_pagi_petang', 'Dzikir pagi & petang', 10),
    ('pai.tematik', 'kodifikasi', 'Sejarah pembukuan Al-Qur''an', 7)
  ) as x(parent, slug, title, ord)
  join public.syllabus_topics p on p.code = x.parent
on conflict (code) do nothing;

update public.syllabus_topics set title = 'Sifat wajib, mustahil & jaiz bagi Allah'
 where code = 'pai.akidah.sifat_allah' and title = 'Sifat wajib & mustahil bagi Allah';

-- Di luar silabus dewasa: disembunyikan dari halaman publik, bisa diaktifkan lagi di Admin → Konten → Silabus
update public.syllabus_topics set active = false
 where code in ('pai.akidah.sifat_rasul', 'pai.fiqh.ibadah.haji_umrah', 'pai.fiqh.ibadah.qurban_aqiqah', 'pai.sejarah.khulafaur_rasyidin');
