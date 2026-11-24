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
