-- =============================================================================
-- 0034 — Silabus publik per kelas & pertemuan (docs/SILABUS_Dewasa.md).
-- Tabel rencana sesi tetap tertutup untuk publik; yang dibuka hanya judul, ringkasan, poin latihan, dan topik
-- dari level dewasa terbit, beserta harganya (policy_settings tidak terbaca pengunjung). Bahan ajar (body_md) tidak ikut.
-- =============================================================================
create or replace function public.rpc_public_syllabus()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'slug', pr.slug, 'title', pr.title, 'summary', pr.summary, 'levels', lv.items) order by pr.sort_order), '[]'::jsonb)
    from public.programs pr
    cross join lateral (
      select jsonb_agg(jsonb_build_object(
               'id', l.id, 'number', l.number, 'title', l.title, 'focus', l.focus, 'learner', l.typical_learner,
               'session_count', l.session_count, 'weeks', l.duration_weeks, 'outcomes', l.outcomes,
               'group_price', coalesce((public.setting('pricing.group_per_session'))::bigint, 50000) * l.session_count,
               'private', (select jsonb_build_object('product_id', p.id, 'price', p.price_idr, 'minutes', p.session_minutes)
                             from public.products p where p.level_id = l.id and p.kind = 'private_credits' and p.active and p.max_participants = 1
                            order by p.price_idr limit 1),
               'sessions', coalesce((
                 select jsonb_agg(jsonb_build_object(
                          'seq', p.seq, 'title', p.title, 'summary', p.summary, 'objectives', p.objectives,
                          'topics', coalesce((select jsonb_agg(t.title order by t.sort_order, t.title)
                                                from public.level_session_plan_topics pt join public.syllabus_topics t on t.id = pt.topic_id
                                               where pt.plan_id = p.id and t.active), '[]'::jsonb)) order by p.seq)
                   from public.level_session_plans p where p.level_id = l.id and p.seq <= l.session_count), '[]'::jsonb)
             ) order by l.number) as items
        from public.levels l
       where l.program_id = pr.id and l.status = 'published' and l.track = 'standard' and l.segment = 'adult' and l.outcomes <> '[]'::jsonb
    ) lv
   where pr.status = 'published' and lv.items is not null
$$;
revoke execute on function public.rpc_public_syllabus() from public;
grant execute on function public.rpc_public_syllabus() to anon, authenticated, service_role;
