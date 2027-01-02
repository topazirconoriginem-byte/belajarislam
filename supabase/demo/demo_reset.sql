-- =============================================================================
-- RESET DATA DEMO — cadangkan lalu hapus kelas demo (ID dc000000-…), order, kredit, dan progres
-- akun demo, lalu arsipkan level di luar silabus dewasa. Jalankan sebagai postgres, lalu demo_seed.sql.
--
-- Akun (demo maupun asli) tidak dihapus. Berhenti bila ada akun atau order asli di kelas demo.
-- Cadangan: skema demo_backup, diisi sekali saja. Skema ini tidak dapat diakses lewat API.
-- =============================================================================
begin;

create temp table _usr on commit drop as select id from public.profiles where email like '%@nahwa.test' or email like '%@anak.nahwa.invalid';
create temp table _ord on commit drop as select id from public.orders where buyer_id in (select id from _usr) and beneficiary_id in (select id from _usr);
create temp table _cls on commit drop as
  select id from public.classes where id::text like 'dc000000-0000-4000-8000-%' or source_order_id in (select id from _ord)
     or id in (select class_id from public.trials where user_id in (select id from _usr));
create temp table _ses on commit drop as select id from public.sessions where class_id in (select id from _cls);
create temp table _prd on commit drop as
  select id from public.products where kind = 'group_class' and (class_id in (select id from _cls)
     or id in (select price_product_id from public.classes where id in (select id from _cls)));

do $$
begin
  if exists (select 1 from public.class_members where class_id in (select id from _cls) and user_id not in (select id from _usr))
     or exists (select 1 from public.waitlist_entries where class_id in (select id from _cls) and user_id not in (select id from _usr))
     or exists (select 1 from public.order_items where (class_id in (select id from _cls) or product_id in (select id from _prd))
                   and order_id not in (select id from _ord)) then
    raise exception 'Ada akun atau order asli di kelas demo; reset dibatalkan';
  end if;
end $$;

-- 1. Cadangan
do $$
declare r record;
begin
  if to_regnamespace('demo_backup') is not null then return; end if;
  create schema demo_backup;
  revoke all on schema demo_backup from public;
  for r in select * from (values
    ('classes', 'id in (select id from _cls)'),
    ('products', 'id in (select id from _prd)'),
    ('sessions', 'id in (select id from _ses)'),
    ('session_meeting_links', 'session_id in (select id from _ses)'),
    ('attendance', 'session_id in (select id from _ses)'),
    ('class_members', 'class_id in (select id from _cls)'),
    ('waitlist_entries', 'class_id in (select id from _cls)'),
    ('assignments', 'class_id in (select id from _cls)'),
    ('announcements', 'class_id in (select id from _cls)'),
    ('class_session_plans', 'class_id in (select id from _cls)'),
    ('class_session_plan_lessons', 'plan_id in (select id from public.class_session_plans where class_id in (select id from _cls))'),
    ('class_session_plan_topics', 'plan_id in (select id from public.class_session_plans where class_id in (select id from _cls))'),
    ('bookings', 'class_id in (select id from _cls)'),
    ('credit_ledger', 'user_id in (select id from _usr)'),
    ('orders', 'id in (select id from _ord)'),
    ('order_items', 'order_id in (select id from _ord)'),
    ('payments', 'order_id in (select id from _ord)'),
    ('trials', 'user_id in (select id from _usr)'),
    ('lesson_progress', 'user_id in (select id from _usr)'),
    ('memorization_progress', 'user_id in (select id from _usr)'),
    ('memorization_log', 'user_id in (select id from _usr)'),
    ('levels', 'true')
  ) as x(t, w) loop
    execute format('create table demo_backup.%I as select * from public.%I where %s', r.t, r.t, r.w);
  end loop;
end $$;

-- 2. Hapus (urutan mengikuti foreign key tanpa cascade)
delete from public.certificates where level_result_id in (select id from public.level_results where class_id in (select id from _cls));
delete from public.level_results where class_id in (select id from _cls);
update public.bookings set credit_ledger_id = null where class_id in (select id from _cls);
delete from public.credit_ledger where user_id in (select id from _usr) and grant_id is not null;
delete from public.credit_ledger where user_id in (select id from _usr);
delete from public.bookings where class_id in (select id from _cls);
delete from public.level_exams where class_id in (select id from _cls);
delete from public.class_members where class_id in (select id from _cls);
delete from public.refunds where order_id in (select id from _ord);
delete from public.payments where order_id in (select id from _ord);
delete from public.order_items where order_id in (select id from _ord);
update public.products set class_id = null where id in (select id from _prd);
delete from public.classes where id in (select id from _cls);
delete from public.products where id in (select id from _prd);
delete from public.orders where id in (select id from _ord);
delete from public.lesson_progress where user_id in (select id from _usr);
delete from public.memorization_log where user_id in (select id from _usr);
delete from public.memorization_progress where user_id in (select id from _usr);
delete from public.notifications where user_id in (select id from _usr) and sent_at is null;

-- Rekening contoh dari demo_seed.sql; rekening asli tidak tersentuh
update public.policy_settings set value = '""'::jsonb
 where key = 'payment.manual_instructions'
   and value = to_jsonb('DATA CONTOH, JANGAN TRANSFER. Bank Contoh 000-000-0000 a.n. ilmuone (contoh)'::text);

-- 3. Level di luar silabus dewasa (Tahsin & Agama Islam 21–26) tidak lagi terbit
update public.levels l set status = 'archived'
  from public.programs pr
 where pr.id = l.program_id and pr.slug in ('tahsin', 'pai') and l.status = 'published' and l.number not between 21 and 26
   and not exists (select 1 from public.classes c where c.level_id = l.id);

commit;
