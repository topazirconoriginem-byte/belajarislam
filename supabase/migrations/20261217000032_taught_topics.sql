-- =============================================================================
-- 0032 — Silabus publik hanya menampilkan topik yang diajarkan di level terbit.
-- Tabel rencana sesi tertutup untuk publik, jadi hanya daftar ID topiknya yang dibuka.
-- =============================================================================
create or replace function public.rpc_taught_topics()
returns setof uuid language sql stable security definer set search_path = public as $$
  select distinct t.topic_id
    from public.level_session_plan_topics t
    join public.level_session_plans p on p.id = t.plan_id
    join public.levels l on l.id = p.level_id and l.status = 'published'
$$;
revoke execute on function public.rpc_taught_topics() from public;
grant execute on function public.rpc_taught_topics() to anon, authenticated, service_role;
