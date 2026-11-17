-- =============================================================================
-- 0012 Hardening dari Supabase security advisor
-- =============================================================================
do $$
declare d text;
begin
  d := pg_get_functiondef('public.fn_class_progress(uuid,uuid)'::regprocedure);
  if position(' or auth.uid() is null) then' in d) > 0 then
    execute replace(d, ' or auth.uid() is null) then', ') then');
  end if;
end $$;

alter function public.age_years(date, date) set search_path = public;
alter function public.audit_events_immutable() set search_path = public;
alter function public.touch_updated_at() set search_path = public;
alter function public.nhw_raise(text, text) set search_path = public;
alter function public.enforce_class_transition() set search_path = public;
alter function public.guard_lesson_status() set search_path = public;
revoke execute on function public.rpc_classmates(uuid), public.rpc_quiz_answers(uuid), public.rpc_review_lesson(uuid, text, text) from anon, public;
revoke execute on function public.enforce_class_capacity(), public.validate_class_row() from anon, authenticated, public;

-- Saldo kredit hanya untuk diri sendiri, wali, staf, atau proses internal (service role)
create or replace function public.credit_balance(p_user uuid)
returns int language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null or p_user = auth.uid() or public.is_guardian_of(p_user) or public.is_staff()
    then (select coalesce(sum(remaining), 0)::int from (
      select g.delta + coalesce((select sum(c.delta) from public.credit_ledger c where c.grant_id = g.id), 0) as remaining
        from public.credit_ledger g
       where g.user_id = p_user and g.grant_id is null and (g.expires_at is null or g.expires_at > now())) t where remaining > 0)
    else null end
$$;
