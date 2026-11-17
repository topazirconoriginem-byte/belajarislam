-- =============================================================================
-- 0009 RPC: setoran & koreksi, penempatan, kuis, lesson, progres (§8), ujian, syahadah
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Akses rekaman setoran (FR-STR-11): peserta, pengajarnya, musyrif, wali (jika diizinkan)
-- ---------------------------------------------------------------------------
create or replace function public.guardian_may_hear(p_minor uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select case public.setting('guardian.can_hear_recitations') #>> '{}'
    when 'always' then true
    when 'teen_consent' then coalesce((select granted from public.current_consents
                                        where subject_user_id = p_minor and kind = 'teen_recording_share'), false)
    else false end
$$;

create or replace function public.can_access_submission(p_submission uuid, p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.recitation_submissions s
     where s.id = p_submission and (
       s.user_id = p_user
       or public.is_class_teacher(s.class_id, p_user)
       or public.supervises_class(s.class_id, p_user)
       or (public.is_guardian_of(s.user_id, p_user) and public.guardian_may_hear(s.user_id))
     ))
$$;

-- ---------------------------------------------------------------------------
-- Setoran
-- ---------------------------------------------------------------------------
create or replace function public.rpc_create_submission(p_class uuid, p_assignment uuid default null)
returns table (id uuid, attempt int, max_seconds int)
language plpgsql security definer set search_path = public as $$
declare
  v_a public.assignments;
  v_attempt int;
  v_max int := (public.setting('recitation.max_seconds'))::int;
  v_id uuid;
begin
  -- AC: akun remaja tanpa persetujuan wali tidak dapat mengunggah rekaman
  if not public.account_active() then perform public.nhw_raise('ACCOUNT_NOT_ACTIVE', 'Akun belum aktif'); end if;
  if not public.is_class_member(p_class) then perform public.nhw_raise('FORBIDDEN', 'Anda bukan peserta kelas ini'); end if;
  if p_assignment is not null then
    select * into v_a from public.assignments a where a.id = p_assignment and a.class_id = p_class;
    if not found then perform public.nhw_raise('NOT_FOUND', 'Tugas tidak ditemukan'); end if;
    v_max := v_a.max_seconds;
    if exists (select 1 from public.recitation_submissions s where s.assignment_id = p_assignment and s.user_id = auth.uid()
                and s.status in ('submitted', 'accepted')) then
      perform public.nhw_raise('ALREADY', 'Setoran sudah dikirim dan menunggu/selesai dinilai');
    end if;
  else
    -- Setoran bebas: batas per minggu (FR-STR-10)
    if (select count(*) from public.recitation_submissions s where s.user_id = auth.uid() and s.assignment_id is null
         and s.created_at > now() - interval '7 days' and s.status <> 'draft') >= 3 then
      perform public.nhw_raise('LIMIT', 'Batas setoran bebas minggu ini tercapai');
    end if;
  end if;
  -- Pakai ulang draft yang ada
  select s.id, s.attempt into v_id, v_attempt from public.recitation_submissions s
   where s.user_id = auth.uid() and s.class_id = p_class and s.assignment_id is not distinct from p_assignment and s.status = 'draft'
   order by s.created_at desc limit 1;
  if v_id is null then
    select coalesce(max(s.attempt), 0) + 1 into v_attempt from public.recitation_submissions s
     where s.user_id = auth.uid() and s.assignment_id is not distinct from p_assignment and s.class_id = p_class;
    insert into public.recitation_submissions (assignment_id, class_id, user_id, attempt)
    values (p_assignment, p_class, auth.uid(), v_attempt) returning recitation_submissions.id into v_id;
  end if;
  id := v_id; attempt := v_attempt; max_seconds := v_max;
  return next;
end $$;

create or replace function public.rpc_submit_recitation(p_submission uuid, p_audio_path text, p_mime text, p_duration int)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_s public.recitation_submissions;
  v_max int;
begin
  select * into v_s from public.recitation_submissions where id = p_submission for update;
  if not found or v_s.user_id <> auth.uid() then perform public.nhw_raise('FORBIDDEN', 'Tidak berwenang'); end if;
  if v_s.status <> 'draft' then perform public.nhw_raise('STATE', 'Setoran sudah dikirim'); end if;
  if not public.account_active() then perform public.nhw_raise('ACCOUNT_NOT_ACTIVE', 'Akun belum aktif'); end if;
  if p_audio_path is distinct from (auth.uid()::text || '/' || p_submission::text || '.' || split_part(p_audio_path, '.', 2)) then
    perform public.nhw_raise('BAD_PATH', 'Lokasi berkas tidak valid');
  end if;
  if p_mime not in ('audio/webm', 'audio/ogg', 'audio/mp4', 'audio/aac', 'audio/mpeg') then
    perform public.nhw_raise('BAD_FORMAT', 'Format audio tidak didukung');
  end if;
  v_max := coalesce((select max_seconds from public.assignments where id = v_s.assignment_id), (public.setting('recitation.max_seconds'))::int);
  if p_duration is null or p_duration < 1 or p_duration > v_max + 5 then
    perform public.nhw_raise('DURATION', 'Durasi rekaman melebihi batas');
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'recitations' and name = p_audio_path) then
    perform public.nhw_raise('UPLOAD_MISSING', 'Rekaman belum terunggah sepenuhnya');
  end if;
  update public.recitation_submissions set audio_path = p_audio_path, mime_type = p_mime, duration_sec = p_duration,
         status = 'submitted', submitted_at = now(),
         due_review_at = now() + make_interval(hours => (public.setting('recitation.review_sla_hours'))::int)
   where id = p_submission;
  insert into public.learning_events (user_id, event, class_id, ref_id) values (auth.uid(), 'RECITATION_SUBMITTED', v_s.class_id, p_submission);
  update public.level_exams set submission_id = p_submission, status = 'submitted'
   where assignment_id = v_s.assignment_id and learner_id = auth.uid() and status = 'assigned' and v_s.assignment_id is not null;
end $$;

-- Koreksi (FR-STR-07): skor rubrik per kompetensi, komentar bertanda waktu, balasan audio, status akhir.
-- p_scores: {"<competency_id>": 3, ...}; p_annotations: [{"timestamp_ms":1200,"comment":"...","audio_path":"..."}]
create or replace function public.rpc_review_submission(
  p_submission uuid, p_outcome public.submission_status, p_summary text, p_scores jsonb, p_annotations jsonb default '[]'::jsonb
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_s public.recitation_submissions;
  v_c public.classes;
  v_review uuid;
  v_is_exam boolean;
  k text; v jsonb; a jsonb;
begin
  select * into v_s from public.recitation_submissions where id = p_submission for update;
  if not found then perform public.nhw_raise('NOT_FOUND', 'Setoran tidak ditemukan'); end if;
  if not (public.is_class_teacher(v_s.class_id) or public.supervises_class(v_s.class_id)) then
    perform public.nhw_raise('FORBIDDEN', 'Hanya pengajar kelas atau musyrif');
  end if;
  if v_s.status <> 'submitted' then perform public.nhw_raise('STATE', 'Setoran tidak menunggu koreksi'); end if;
  if p_outcome not in ('needs_redo', 'accepted') then perform public.nhw_raise('BAD_INPUT', 'Status akhir tidak valid'); end if;
  select * into v_c from public.classes where id = v_s.class_id;
  v_is_exam := coalesce((select is_exam from public.assignments where id = v_s.assignment_id), false);

  if v_is_exam and exists (select 1 from public.level_competencies lc where lc.level_id = v_c.level_id and lc.required
                            and not (p_scores ? lc.competency_id::text)) then
    perform public.nhw_raise('SCORES_INCOMPLETE', 'Ujian level: semua kompetensi wajib harus dinilai');
  end if;

  insert into public.recitation_reviews (submission_id, reviewer_id, outcome, summary)
  values (p_submission, auth.uid(), p_outcome, p_summary) returning id into v_review;

  for k, v in select * from jsonb_each(coalesce(p_scores, '{}'::jsonb)) loop
    insert into public.rubric_scores (subject, subject_id, learner_id, class_id, level_id, competency_id, score, scorer_id)
    values (case when v_is_exam then 'exam'::public.score_subject else 'submission'::public.score_subject end,
            p_submission, v_s.user_id, v_s.class_id, v_c.level_id, k::uuid, (v #>> '{}')::int, auth.uid());
  end loop;

  for a in select * from jsonb_array_elements(coalesce(p_annotations, '[]'::jsonb)) loop
    if a ? 'audio_path' and (a->>'audio_path') not like auth.uid()::text || '/%' then
      perform public.nhw_raise('BAD_PATH', 'Lokasi audio balasan tidak valid');
    end if;
    insert into public.review_annotations (review_id, timestamp_ms, comment, audio_path)
    values (v_review, (a->>'timestamp_ms')::int, nullif(a->>'comment', ''), nullif(a->>'audio_path', ''));
  end loop;

  update public.recitation_submissions set status = p_outcome where id = p_submission;

  insert into public.learning_events (user_id, event, class_id, ref_id) values
    (v_s.user_id, 'RECITATION_REVIEWED', v_s.class_id, p_submission),
    (v_s.user_id, case when p_outcome = 'accepted' then 'RECITATION_ACCEPTED' else 'RECITATION_RETURNED' end, v_s.class_id, p_submission);

  if v_is_exam then
    update public.level_exams set status = 'scored', scored_by = auth.uid(), scored_at = now()
     where submission_id = p_submission and status = 'submitted';
    insert into public.learning_events (user_id, event, class_id, ref_id) values (v_s.user_id, 'LEVEL_EXAM_SCORED', v_s.class_id, p_submission);
  end if;

  insert into public.notifications (user_id, channel, template, payload, dedupe_key)
  select v_s.user_id, ch, 'recitation_returned', jsonb_build_object('submission_id', p_submission, 'outcome', p_outcome),
         'review:' || p_submission || ':' || ch
    from unnest(array['email', 'whatsapp']) ch
  on conflict (dedupe_key) do nothing;
  return v_review;
end $$;

-- ---------------------------------------------------------------------------
-- Tugas (setoran) oleh pengajar
-- ---------------------------------------------------------------------------
create or replace function public.rpc_create_assignment(
  p_class uuid, p_title text, p_instructions text, p_due timestamptz, p_session uuid default null,
  p_max_seconds int default null, p_required boolean default true
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.is_class_teacher(p_class) and not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya pengajar kelas'); end if;
  insert into public.assignments (class_id, session_id, title, instructions, due_at, max_seconds, is_required, created_by)
  values (p_class, p_session, p_title, p_instructions, p_due,
          coalesce(p_max_seconds, (public.setting('recitation.max_seconds'))::int), p_required, auth.uid())
  returning id into v_id;
  insert into public.notifications (user_id, channel, template, payload, dedupe_key)
  select m.user_id, 'email', 'assignment_new', jsonb_build_object('assignment_id', v_id), 'assign:' || v_id || ':' || m.user_id
    from public.class_members m where m.class_id = p_class and m.status = 'active';
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Tes penempatan (§5.6)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_start_placement(p_program uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_last timestamptz;
begin
  if not public.account_active() then perform public.nhw_raise('ACCOUNT_NOT_ACTIVE', 'Akun belum aktif'); end if;
  select id into v_id from public.placement_tests where user_id = auth.uid() and program_id = p_program and status = 'in_progress';
  if v_id is not null then return v_id; end if;
  select max(submitted_at) into v_last from public.placement_tests where user_id = auth.uid() and program_id = p_program and status <> 'in_progress';
  if v_last is not null and v_last > now() - make_interval(days => (public.setting('placement.retake_days'))::int) then
    perform public.nhw_raise('RETAKE_WAIT', 'Tes penempatan dapat diulang setelah jeda yang ditentukan');
  end if;
  insert into public.placement_tests (user_id, program_id) values (auth.uid(), p_program) returning id into v_id;
  return v_id;
end $$;

create or replace function public.rpc_save_placement_recording(p_test uuid, p_passage uuid, p_audio_path text, p_duration int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.placement_tests where id = p_test and user_id = auth.uid() and status = 'in_progress') then
    perform public.nhw_raise('FORBIDDEN', 'Tes tidak ditemukan');
  end if;
  if p_audio_path not like auth.uid()::text || '/placement/%' then perform public.nhw_raise('BAD_PATH', 'Lokasi berkas tidak valid'); end if;
  insert into public.placement_recordings (test_id, passage_id, audio_path, duration_sec)
  values (p_test, p_passage, p_audio_path, p_duration)
  on conflict (test_id, passage_id) do update set audio_path = excluded.audio_path, duration_sec = excluded.duration_sec, created_at = now();
end $$;

create or replace function public.rpc_submit_placement(p_test uuid, p_quiz_attempt uuid default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.placement_tests where id = p_test and user_id = auth.uid() and status = 'in_progress') then
    perform public.nhw_raise('FORBIDDEN', 'Tes tidak ditemukan');
  end if;
  if (select count(*) from public.placement_recordings where test_id = p_test) < 3 then
    perform public.nhw_raise('INCOMPLETE', 'Rekam minimal 3 potongan bacaan');
  end if;
  update public.placement_tests set status = 'submitted', submitted_at = now(), quiz_attempt_id = p_quiz_attempt,
         due_at = now() + make_interval(hours => (public.setting('placement.review_sla_hours'))::int)
   where id = p_test;
  insert into public.learning_events (user_id, event, ref_id) values (auth.uid(), 'PLACEMENT_SUBMITTED', p_test);
end $$;

create or replace function public.rpc_score_placement(p_test uuid, p_level uuid, p_scores jsonb, p_notes text)
returns void language plpgsql security definer set search_path = public as $$
declare v_t public.placement_tests; k text; v jsonb;
begin
  if not public.has_any_role(array['teacher', 'musyrif']::public.app_role[]) then
    perform public.nhw_raise('FORBIDDEN', 'Hanya pengajar atau musyrif');
  end if;
  select * into v_t from public.placement_tests where id = p_test for update;
  if v_t.status <> 'submitted' then perform public.nhw_raise('STATE', 'Tes tidak menunggu penilaian'); end if;
  if v_t.user_id = auth.uid() then perform public.nhw_raise('FORBIDDEN', 'Tidak dapat menilai diri sendiri'); end if;
  insert into public.placement_results (test_id, recommended_level_id, notes, scored_by) values (p_test, p_level, p_notes, auth.uid());
  for k, v in select * from jsonb_each(coalesce(p_scores, '{}'::jsonb)) loop
    insert into public.rubric_scores (subject, subject_id, learner_id, level_id, competency_id, score, scorer_id)
    values ('placement', p_test, v_t.user_id, p_level, k::uuid, (v #>> '{}')::int, auth.uid());
  end loop;
  update public.placement_tests set status = 'scored' where id = p_test;
  insert into public.learning_events (user_id, event, ref_id) values (v_t.user_id, 'PLACEMENT_SCORED', p_test);
  insert into public.notifications (user_id, channel, template, payload, dedupe_key)
  select v_t.user_id, ch, 'placement_result', jsonb_build_object('test_id', p_test), 'placement:' || p_test || ':' || ch
    from unnest(array['email', 'whatsapp']) ch;
  -- Wali menerima rekomendasi juga (§6.3)
  insert into public.notifications (user_id, channel, template, payload, dedupe_key)
  select g.guardian_user_id, 'email', 'placement_result_guardian', jsonb_build_object('test_id', p_test, 'minor', v_t.user_id),
         'placement:' || p_test || ':g:' || g.guardian_user_id
    from public.guardian_links g where g.minor_user_id = v_t.user_id and g.status = 'active';
end $$;

-- Level yang boleh dipilih peserta: rekomendasi atau satu tingkat di bawah (atau override musyrif).
create or replace function public.allowed_level_numbers(p_learner uuid, p_program uuid)
returns int[] language sql stable security definer set search_path = public as $$
  select case when r.id is null then '{}'::int[]
              when r.override_level_id is not null and r.override_approved_by is not null
                then array[(select number from public.levels where id = r.override_level_id)]
                     || array[l.number, greatest(l.number - 1, 0)]
              else array[l.number, greatest(l.number - 1, 0)] end
    from public.placement_tests t
    join public.placement_results r on r.test_id = t.id
    join public.levels l on l.id = r.recommended_level_id
   where t.user_id = p_learner and t.program_id = p_program and t.status = 'scored'
   order by r.scored_at desc limit 1
$$;

-- ---------------------------------------------------------------------------
-- Kuis — dinilai di server; kunci jawaban tidak pernah ke klien
-- ---------------------------------------------------------------------------
create or replace function public.rpc_submit_quiz(p_quiz uuid, p_answers jsonb, p_lesson uuid default null)
returns table (attempt_id uuid, score_pct numeric, passed boolean, results jsonb)
language plpgsql security definer set search_path = public as $$
declare
  q record;
  v_total int := 0; v_right int := 0;
  v_res jsonb := '{}'::jsonb;
  v_ok boolean;
  v_pass int;
begin
  if not public.account_active() then perform public.nhw_raise('ACCOUNT_NOT_ACTIVE', 'Akun belum aktif'); end if;
  select pass_pct into v_pass from public.quizzes where id = p_quiz;
  for q in select id, answer, explanation from public.quiz_questions where quiz_id = p_quiz loop
    v_total := v_total + 1;
    v_ok := (p_answers -> q.id::text) = q.answer;
    if v_ok then v_right := v_right + 1; end if;
    v_res := v_res || jsonb_build_object(q.id::text, jsonb_build_object('correct', v_ok, 'explanation', q.explanation));
  end loop;
  if v_total = 0 then perform public.nhw_raise('EMPTY', 'Kuis kosong'); end if;
  score_pct := round(100.0 * v_right / v_total, 2);
  passed := score_pct >= v_pass;
  results := v_res;
  insert into public.quiz_attempts (quiz_id, user_id, answers, score_pct, passed)
  values (p_quiz, auth.uid(), p_answers, score_pct, passed) returning id into attempt_id;
  insert into public.learning_events (user_id, event, ref_id) values (auth.uid(), 'QUIZ_SUBMITTED', attempt_id);
  -- FR-LRN-08: kuis selesai otomatis saat dikerjakan
  if p_lesson is not null then
    insert into public.lesson_progress (user_id, lesson_id, watched_pct, completed_at) values (auth.uid(), p_lesson, 100, now())
    on conflict (user_id, lesson_id) do update set completed_at = coalesce(public.lesson_progress.completed_at, now());
    insert into public.learning_events (user_id, event, ref_id) values (auth.uid(), 'LESSON_COMPLETED', p_lesson);
  end if;
  return next;
end $$;

-- FR-LRN-08: video selesai otomatis ≥90% ditonton; materi baca ditandai manual.
create or replace function public.rpc_lesson_progress(p_lesson uuid, p_watched_pct numeric default null, p_mark_complete boolean default false)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_kind public.lesson_kind;
  v_done boolean;
  v_new boolean;
begin
  if not public.account_active() then perform public.nhw_raise('ACCOUNT_NOT_ACTIVE', 'Akun belum aktif'); end if;
  select kind into v_kind from public.lessons where id = p_lesson and status = 'published';
  if not found then perform public.nhw_raise('NOT_FOUND', 'Materi tidak ditemukan'); end if;
  v_done := case
    when v_kind in ('video', 'audio') then coalesce(p_watched_pct, 0) >= 90
    when v_kind = 'quiz' then false
    else p_mark_complete end;
  v_new := not exists (select 1 from public.lesson_progress where user_id = auth.uid() and lesson_id = p_lesson);
  insert into public.lesson_progress (user_id, lesson_id, watched_pct, completed_at)
  values (auth.uid(), p_lesson, coalesce(p_watched_pct, 0), case when v_done then now() end)
  on conflict (user_id, lesson_id) do update set
    watched_pct = greatest(public.lesson_progress.watched_pct, excluded.watched_pct),
    completed_at = coalesce(public.lesson_progress.completed_at, excluded.completed_at);
  if v_new then insert into public.learning_events (user_id, event, ref_id) values (auth.uid(), 'LESSON_STARTED', p_lesson); end if;
  if v_done then insert into public.learning_events (user_id, event, ref_id) values (auth.uid(), 'LESSON_COMPLETED', p_lesson); end if;
  return v_done;
end $$;

-- ---------------------------------------------------------------------------
-- Mesin Progres & Kompetensi (§8) — dua sumbu, tidak pernah digabung.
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
  v_comp jsonb; v_req int; v_met int; mastery numeric;
begin
  if not (p_learner = auth.uid() or public.is_guardian_of(p_learner) or public.is_class_teacher(p_class)
          or public.supervises_class(p_class) or public.is_ops() or auth.uid() is null) then
    perform public.nhw_raise('FORBIDDEN', 'Tidak berwenang');
  end if;
  select * into v_c from public.classes where id = p_class;

  -- Sesi wajib: sesi yang sudah lewat & tidak dibatalkan. Privat: sesi ber-booking yang tidak dibatalkan sesuai kebijakan.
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

  -- Penguasaan: skor terbaru per kompetensi dari setoran Diterima atau ujian
  with latest as (
    select distinct on (rs.competency_id) rs.competency_id, rs.score, rs.scored_at
      from public.rubric_scores rs
      left join public.recitation_submissions s on rs.subject in ('submission', 'exam') and s.id = rs.subject_id
     where rs.learner_id = p_learner and rs.level_id = v_c.level_id and not rs.is_calibration
       and (rs.subject = 'exam' or (rs.subject = 'submission' and s.status = 'accepted'))
     order by rs.competency_id, rs.scored_at desc
  ), hist as (
    select rs.competency_id, jsonb_agg(rs.score order by rs.scored_at) as trend
      from public.rubric_scores rs
     where rs.learner_id = p_learner and rs.level_id = v_c.level_id and not rs.is_calibration
     group by rs.competency_id
  )
  select jsonb_agg(jsonb_build_object(
           'competency_id', c.id, 'code', c.code, 'name', c.name, 'required', lc.required, 'min_score', lc.min_score,
           'score', l.score, 'trend', coalesce(h.trend, '[]'::jsonb)) order by c.sort_order),
         count(*) filter (where lc.required),
         count(*) filter (where lc.required and l.score >= lc.min_score)
    into v_comp, v_req, v_met
    from public.level_competencies lc
    join public.competencies c on c.id = lc.competency_id
    left join latest l on l.competency_id = lc.competency_id
    left join hist h on h.competency_id = lc.competency_id
   where lc.level_id = v_c.level_id;

  mastery := case when coalesce(v_req, 0) = 0 then null else round(100.0 * v_met / v_req, 1) end;

  return jsonb_build_object(
    'engagement', jsonb_build_object('pct', engagement,
       'attendance', jsonb_build_object('done', v_sess_attended, 'total', v_sess_total, 'pct', round(100 * att, 1)),
       'recitation', jsonb_build_object('done', v_asg_sent, 'total', v_asg_total, 'pct', round(100 * rec, 1)),
       'lessons',    jsonb_build_object('done', v_les_done, 'total', v_les_total, 'pct', round(100 * les, 1))),
    'mastery', jsonb_build_object('pct', mastery, 'met', v_met, 'required', v_req, 'competencies', coalesce(v_comp, '[]'::jsonb))
  );
end $$;

-- ---------------------------------------------------------------------------
-- Ujian level (FR-ASM-04) → persetujuan musyrif (FR-QA-04) → syahadah (FR-CRT-01)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_assign_level_exam(p_class uuid, p_learners uuid[], p_due timestamptz, p_instructions text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_c public.classes; v_asg uuid; u uuid; v_attempt int;
begin
  if not public.is_class_teacher(p_class) and not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya pengajar kelas'); end if;
  select * into v_c from public.classes where id = p_class;
  insert into public.assignments (class_id, title, instructions, due_at, is_exam, is_required, created_by)
  values (p_class, 'Ujian Level (Munaqasyah)', p_instructions, p_due, true, true, auth.uid()) returning id into v_asg;
  foreach u in array p_learners loop
    if not public.is_class_member(p_class, u) then perform public.nhw_raise('NOT_MEMBER', 'Peserta bukan anggota kelas'); end if;
    select coalesce(max(attempt), 0) + 1 into v_attempt from public.level_exams where class_id = p_class and learner_id = u;
    insert into public.level_exams (class_id, learner_id, level_id, assignment_id, attempt)
    values (p_class, u, v_c.level_id, v_asg, v_attempt);
  end loop;
  return v_asg;
end $$;

create or replace function public.next_certificate_number()
returns text language sql volatile security definer set search_path = public as $$
  select 'NHW/' || to_char(now(), 'YYYY') || '/' || lpad((count(*) + 1)::text, 5, '0') || '-' ||
         upper(substr(encode(extensions.gen_random_bytes(3), 'hex'), 1, 4))
    from public.certificates where issued_at >= date_trunc('year', now())
$$;

create or replace function public.rpc_decide_level_exam(p_exam uuid, p_approve boolean, p_remedial_plan text default null, p_retake_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_e public.level_exams;
  v_c public.classes;
  rules jsonb := public.setting('progress.pass_rules');
  prog jsonb;
  v_exam_ok boolean;
  v_passed boolean;
  v_result uuid;
  v_cert text;
begin
  select * into v_e from public.level_exams where id = p_exam for update;
  if not found then perform public.nhw_raise('NOT_FOUND', 'Ujian tidak ditemukan'); end if;
  select * into v_c from public.classes where id = v_e.class_id;
  if not (public.supervises_class(v_e.class_id) or (public.has_role('musyrif') and public.is_ops())) then
    perform public.nhw_raise('FORBIDDEN', 'Hanya musyrif penyupervisi');
  end if;
  if v_e.status <> 'scored' then perform public.nhw_raise('STATE', 'Ujian belum dinilai'); end if;
  if v_e.scored_by = auth.uid() then perform public.nhw_raise('FORBIDDEN', 'Penyetuju harus berbeda dengan penilai'); end if;

  prog := public.fn_class_progress(v_e.class_id, v_e.learner_id);
  -- Ujian: semua kompetensi wajib ≥ ambang (dari skor ujian ini)
  select bool_and(coalesce(rs.score, 0) >= lc.min_score) into v_exam_ok
    from public.level_competencies lc
    left join public.rubric_scores rs on rs.competency_id = lc.competency_id and rs.subject = 'exam' and rs.subject_id = v_e.submission_id
   where lc.level_id = v_e.level_id and lc.required;

  v_passed := p_approve
    and coalesce(v_exam_ok, false)
    and coalesce((prog #>> '{engagement,attendance,pct}')::numeric, 100) >= 100 * (rules->>'attendance_min')::numeric
    and coalesce((prog #>> '{engagement,recitation,pct}')::numeric, 100) >= 100 * (rules->>'recitation_min')::numeric;

  update public.level_exams set status = case when v_passed then 'approved'::public.exam_status else 'rejected'::public.exam_status end,
         approved_by = auth.uid(), approved_at = now(),
         remedial_plan = case when v_passed then null else coalesce(p_remedial_plan, 'Perbaiki kompetensi di bawah ambang lalu ujian ulang') end,
         retake_at = case when v_passed then null else p_retake_at end
   where id = p_exam;

  insert into public.level_results (learner_id, class_id, level_id, exam_id, passed, attendance_pct, recitation_pct, mastery_pct, approved_by)
  values (v_e.learner_id, v_e.class_id, v_e.level_id, p_exam, v_passed,
          coalesce((prog #>> '{engagement,attendance,pct}')::numeric, 0), coalesce((prog #>> '{engagement,recitation,pct}')::numeric, 0),
          coalesce((prog #>> '{mastery,pct}')::numeric, 0), auth.uid())
  returning id into v_result;

  insert into public.learning_events (user_id, event, class_id, ref_id) values (v_e.learner_id, 'LEVEL_EXAM_APPROVED', v_e.class_id, p_exam);
  perform public.log_audit('LEVEL_EXAM_DECIDED', 'level_exams', p_exam::text, v_e.learner_id, jsonb_build_object('passed', v_passed));

  if v_passed then
    update public.class_members set status = 'completed' where class_id = v_e.class_id and user_id = v_e.learner_id and status = 'active';
    v_cert := public.next_certificate_number();
    insert into public.certificates (number, learner_id, level_result_id, learner_name, level_title, program_title, teacher_name, musyrif_name)
    select v_cert, v_e.learner_id, v_result, p.full_name, 'Level ' || l.number || ' — ' || l.title, pr.title,
           coalesce(tp.display_name, tpp.full_name), m.full_name
      from public.profiles p, public.levels l, public.programs pr, public.profiles m, public.profiles tpp
      left join public.teacher_profiles tp on tp.user_id = tpp.id
     where p.id = v_e.learner_id and l.id = v_e.level_id and pr.id = l.program_id and m.id = auth.uid() and tpp.id = v_c.teacher_id;
    insert into public.learning_events (user_id, event, class_id, ref_id) values
      (v_e.learner_id, 'LEVEL_COMPLETED', v_e.class_id, v_result),
      (v_e.learner_id, 'CERTIFICATE_ISSUED', v_e.class_id, v_result);
    insert into public.notifications (user_id, channel, template, payload, dedupe_key)
    values (v_e.learner_id, 'email', 'certificate_issued', jsonb_build_object('number', v_cert), 'cert:' || v_cert);
  else
    insert into public.notifications (user_id, channel, template, payload, dedupe_key)
    values (v_e.learner_id, 'email', 'exam_remedial', jsonb_build_object('exam_id', p_exam), 'remedial:' || p_exam);
  end if;
  return jsonb_build_object('passed', v_passed, 'certificate', v_cert, 'progress', prog);
end $$;

-- Verifikasi publik syahadah (FR-CRT-02): hanya validitas, nama, level, tanggal.
create or replace function public.rpc_verify_certificate(p_number text)
returns table (valid boolean, learner_name text, level_title text, program_title text, issued_at timestamptz)
language sql stable security definer set search_path = public as $$
  select revoked_at is null, learner_name, level_title, program_title, issued_at
    from public.certificates where number = p_number
$$;

create or replace function public.rpc_revoke_certificate(p_number text, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya admin'); end if;
  update public.certificates set revoked_at = now(), revoked_reason = p_reason where number = p_number and revoked_at is null;
  perform public.log_audit('CERTIFICATE_REVOKED', 'certificates', p_number, null, jsonb_build_object('reason', p_reason));
end $$;
