-- =============================================================================
-- 0038 Harga & potongan trial (keputusan 19 & 28 Des 2026)
--  Privat Rp100.000 per pertemuan (4 pertemuan = Rp400.000); kelompok tetap Rp50.000 per pertemuan.
--  Trial Rp50.000. Yang dibayar untuk trial dipotong dari kelas pertama bila pesanannya dibuat paling lambat
--  `trial.credit_days` hari setelah sesi trial. Dihitung otomatis di rpc_create_order, tanpa kode promo.
--  Harga hanya diubah bila masih bernilai bawaan lama, jadi suntingan admin tidak tertimpa.
-- =============================================================================
update public.policy_settings set value = '100000' where key = 'pricing.private_per_session' and value = '75000';
update public.products set price_idr = credits * 100000
 where kind = 'private_credits' and level_id is not null and price_idr = credits * 75000;
update public.products set price_idr = 50000 where kind = 'trial' and price_idr = 35000;

insert into public.policy_settings (key, value, description) values
  ('trial.credit_days', '7', 'Biaya trial dipotong dari kelas pertama bila mendaftar paling lambat berapa hari setelah trial (0 = tanpa potongan)')
on conflict (key) do nothing;

-- discount_idr = seluruh potongan (promo + trial); trial_credit_idr = bagian dari trial.
alter table public.orders
  add column trial_credit_id  uuid references public.trials (id),
  add column trial_credit_idr bigint not null default 0 check (trial_credit_idr >= 0);
-- Satu trial hanya memotong satu pesanan yang masih berlaku
create unique index orders_trial_credit_once on public.orders (trial_credit_id)
 where trial_credit_id is not null and status in ('pending', 'paid', 'partially_refunded');

-- Potongan yang masih berlaku. `pending_order` terisi bila sedang dipakai pesanan yang belum dibayar.
-- Trial yang sesinya sudah lewat tetapi hasilnya belum ditulis pengajar tetap dihitung; tidak hadir tidak.
create or replace function public.fn_trial_credit(p_user uuid)
returns table (trial_id uuid, amount_idr bigint, expires_at timestamptz, pending_order uuid)
language sql stable security definer set search_path = public as $$
  select t.id, o.total_idr, s.end_at + make_interval(days => d.days),
         (select x.id from public.orders x where x.trial_credit_id = t.id and x.status = 'pending' and x.expires_at > now() limit 1)
    from public.trials t
    join public.sessions s on s.id = t.session_id
    join public.orders o on o.id = t.order_id and o.status = 'paid' and o.total_idr > 0
    cross join (select coalesce((public.setting('trial.credit_days'))::int, 0) as days) d
   where t.user_id = p_user and t.status in ('scheduled', 'completed')
     and s.end_at <= now() and s.end_at + make_interval(days => d.days) > now()
     and not exists (
       select 1 from public.orders b join public.order_items i on i.order_id = b.id join public.products p on p.id = i.product_id
        where b.beneficiary_id = p_user and b.status in ('paid', 'partially_refunded') and p.kind in ('group_class', 'private_credits'))
   order by s.end_at desc limit 1
$$;

create or replace function public.rpc_trial_credit()
returns table (amount_idr bigint, expires_at timestamptz, pending_order uuid)
language sql stable security definer set search_path = public as $$
  select c.amount_idr, c.expires_at, c.pending_order from public.fn_trial_credit(auth.uid()) c
$$;
revoke execute on function public.fn_trial_credit(uuid) from public, anon, authenticated;
revoke execute on function public.rpc_trial_credit() from public, anon;
grant execute on function public.fn_trial_credit(uuid) to service_role;
grant execute on function public.rpc_trial_credit() to authenticated, service_role;

-- Penawaran publik ikut memuat batas hari potongan
drop function public.rpc_trial_offer();
create function public.rpc_trial_offer()
returns table (price_idr bigint, minutes int, credit_days int) language sql stable security definer set search_path = public as $$
  select p.price_idr::bigint, coalesce(p.session_minutes, 30), coalesce((public.setting('trial.credit_days'))::int, 0) from public.products p
   where p.kind = 'trial' and p.active and public.feature_on('feature.trial') order by p.created_at limit 1
$$;
revoke execute on function public.rpc_trial_offer() from public;
grant execute on function public.rpc_trial_offer() to anon, authenticated, service_role;

do $$
declare d text; n text; r record;
begin
  for r in select * from (values
    (E'  v_class uuid := p_class;\n',
     E'  v_class uuid := p_class;\n  v_trial uuid;\n  v_credit bigint := 0;\n'),
    (E'  insert into public.orders (buyer_id, beneficiary_id, subtotal_idr, discount_idr, total_idr, promo_code_id, expires_at)\n'
     '  values (auth.uid(), p_beneficiary, v_pr.price_idr, v_discount, v_pr.price_idr - v_discount, v_promo.id,',
     E'  -- Potongan trial untuk kelas pertama; pesanan lama yang lewat batas bayar melepas potongannya\n'
     '  if v_pr.kind in (''group_class'', ''private_credits'') then\n'
     '    update public.orders set status = ''expired'' where beneficiary_id = p_beneficiary and status = ''pending'' and trial_credit_id is not null and expires_at <= now();\n'
     '    select c.trial_id, least(c.amount_idr, v_pr.price_idr - v_discount) into v_trial, v_credit from public.fn_trial_credit(p_beneficiary) c where c.pending_order is null;\n'
     '    v_credit := coalesce(v_credit, 0);\n'
     '    if v_credit = 0 then v_trial := null; end if;\n'
     '  end if;\n\n'
     '  insert into public.orders (trial_credit_id, trial_credit_idr, buyer_id, beneficiary_id, subtotal_idr, discount_idr, total_idr, promo_code_id, expires_at)\n'
     '  values (v_trial, v_credit, auth.uid(), p_beneficiary, v_pr.price_idr, v_discount + v_credit, v_pr.price_idr - v_discount - v_credit, v_promo.id,')
  ) as x(old, new) loop
    d := replace(pg_get_functiondef('public.rpc_create_order(uuid,uuid,uuid,text)'::regprocedure), E'\r\n', E'\n');
    n := replace(d, r.old, r.new);
    if n = d then raise exception 'patch rpc_create_order gagal'; end if;
    execute n;
  end loop;
end $$;

-- Transfer terlambat untuk pesanan kedaluwarsa: tolak dengan pesan jelas bila potongannya sudah dipakai pesanan lain.
create or replace function public.fn_guard_trial_credit()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_other text;
begin
  select number into v_other from public.orders
   where trial_credit_id = new.trial_credit_id and id <> new.id and status in ('pending', 'paid', 'partially_refunded') limit 1;
  if found then
    perform public.nhw_raise('TRIAL_CREDIT_USED', 'Potongan trial pesanan ini sudah dipakai di pesanan ' || v_other || '. Selesaikan pesanan itu dulu');
  end if;
  return new;
end $$;
revoke execute on function public.fn_guard_trial_credit() from public, anon, authenticated;
create trigger orders_trial_credit_guard before update of status on public.orders for each row
  when (new.trial_credit_id is not null and new.status = 'paid' and old.status not in ('pending', 'paid'))
  execute function public.fn_guard_trial_credit();
