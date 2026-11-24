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
