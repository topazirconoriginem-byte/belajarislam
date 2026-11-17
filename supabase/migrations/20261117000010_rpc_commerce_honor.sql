-- =============================================================================
-- 0010 RPC: order & pembayaran (idempoten), refund maker-checker, honor, pesan, retensi, laporan
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Order (FR-PAY-01, 05, 06)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_create_order(p_product uuid, p_beneficiary uuid, p_class uuid default null, p_promo text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_pr public.products;
  v_b public.profiles;
  v_promo public.promo_codes;
  v_discount bigint := 0;
  v_order uuid;
  v_class uuid := p_class;
  v_hold int := (public.setting('payment.seat_hold_minutes'))::int;
begin
  select * into v_pr from public.products where id = p_product and active;
  if not found then perform public.nhw_raise('NOT_FOUND', 'Produk tidak tersedia'); end if;
  select * into v_b from public.profiles where id = p_beneficiary;

  -- FR-PAY-05: transaksi peserta remaja hanya oleh wali
  if v_b.account_type = 'minor' then
    if not public.is_guardian_of(p_beneficiary) then perform public.nhw_raise('GUARDIAN_REQUIRED', 'Pembayaran untuk peserta remaja dilakukan oleh wali'); end if;
  elsif p_beneficiary <> auth.uid() then
    perform public.nhw_raise('FORBIDDEN', 'Tidak berwenang');
  end if;
  if not public.account_active(p_beneficiary) then perform public.nhw_raise('ACCOUNT_NOT_ACTIVE', 'Akun peserta belum aktif'); end if;

  if v_pr.kind = 'group_class' then
    v_class := coalesce(p_class, v_pr.class_id);
    if v_class is null then perform public.nhw_raise('BAD_INPUT', 'Pilih kelas'); end if;
    if (select status from public.classes where id = v_class) not in ('open', 'confirmed') then
      perform public.nhw_raise('CLOSED', 'Pendaftaran kelas ditutup');
    end if;
    if exists (select 1 from public.class_members where class_id = v_class and user_id = p_beneficiary and status = 'active') then
      perform public.nhw_raise('ALREADY', 'Sudah terdaftar di kelas ini');
    end if;
    perform public.check_learner_fits_class(p_beneficiary, v_class);
  end if;

  if p_promo is not null and p_promo <> '' then
    select * into v_promo from public.promo_codes where upper(code) = upper(p_promo) and active
       and (valid_from is null or valid_from <= now()) and (valid_until is null or valid_until > now())
       and (quota is null or used_count < quota) for update;
    if not found then perform public.nhw_raise('PROMO_INVALID', 'Kode promo tidak berlaku'); end if;
    v_discount := least(v_pr.price_idr, coalesce(v_promo.amount_off, v_pr.price_idr * v_promo.percent_off / 100));
  end if;

  -- Batalkan order pending lama untuk produk/kelas yang sama (lepas kursi)
  update public.orders o set status = 'cancelled'
   where o.beneficiary_id = p_beneficiary and o.status = 'pending'
     and exists (select 1 from public.order_items i where i.order_id = o.id and i.product_id = p_product and i.class_id is not distinct from v_class);
  update public.class_members set status = 'withdrawn', left_at = now()
   where user_id = p_beneficiary and class_id = v_class and status = 'held';

  insert into public.orders (buyer_id, beneficiary_id, subtotal_idr, discount_idr, total_idr, promo_code_id, expires_at)
  values (auth.uid(), p_beneficiary, v_pr.price_idr, v_discount, v_pr.price_idr - v_discount, v_promo.id, now() + make_interval(mins => v_hold))
  returning id into v_order;
  insert into public.order_items (order_id, product_id, class_id, unit_price_idr) values (v_order, p_product, v_class, v_pr.price_idr);

  if v_pr.kind = 'group_class' then
    -- FR-PAY-06: kursi ditahan selama pembayaran pending (trigger kapasitas menolak bila penuh)
    insert into public.class_members (class_id, user_id, status, hold_expires_at, order_id)
    values (v_class, p_beneficiary, 'held', now() + make_interval(mins => v_hold), v_order);
  end if;
  return v_order;
end $$;

-- Dipanggil route webhook (service role) setelah verifikasi token/signature. Idempoten (AC).
create or replace function public.svc_apply_payment(
  p_event_key text, p_payload jsonb, p_gateway_ref text, p_status text, p_method text, p_channel text, p_amount bigint
) returns text language plpgsql security definer set search_path = public as $$
declare
  v_event uuid;
  v_o public.orders;
  v_item record;
  v_cap int; v_used int;
begin
  insert into public.webhook_events (gateway, event_key, payload) values ('xendit', p_event_key, p_payload)
  on conflict (gateway, event_key) do nothing returning id into v_event;
  if v_event is null then return 'duplicate'; end if;

  select * into v_o from public.orders where gateway_ref = p_gateway_ref for update;
  if not found then
    update public.webhook_events set processed_at = now(), result = 'unknown_order' where id = v_event;
    return 'unknown_order';
  end if;

  if p_status = 'PAID' or p_status = 'SETTLED' then
    if v_o.status = 'paid' then
      update public.webhook_events set processed_at = now(), result = 'already_paid' where id = v_event;
      return 'already_paid';
    end if;
    if p_amount <> v_o.total_idr then
      update public.webhook_events set processed_at = now(), result = 'amount_mismatch' where id = v_event;
      perform public.log_audit('PAYMENT_AMOUNT_MISMATCH', 'orders', v_o.id::text, v_o.beneficiary_id, jsonb_build_object('got', p_amount));
      return 'amount_mismatch';
    end if;
    update public.orders set status = 'paid', paid_at = now() where id = v_o.id;
    insert into public.payments (order_id, gateway, gateway_ref, method, channel, status, amount_idr, raw_webhook_ref)
    values (v_o.id, 'xendit', p_gateway_ref, p_method, p_channel, 'PAID', p_amount, v_event)
    on conflict do nothing;
    if v_o.promo_code_id is not null then update public.promo_codes set used_count = used_count + 1 where id = v_o.promo_code_id; end if;

    for v_item in select i.*, p.kind, p.credits, p.validity_days from public.order_items i join public.products p on p.id = i.product_id
                   where i.order_id = v_o.id loop
      if v_item.kind = 'group_class' then
        -- FR-CLS-06: enrollment otomatis. Bila hold kedaluwarsa & kelas penuh → tandai untuk refund.
        update public.class_members set status = 'active', hold_expires_at = null
         where order_id = v_o.id and class_id = v_item.class_id and status in ('held', 'withdrawn');
        if not found then
          begin
            insert into public.class_members (class_id, user_id, status, order_id) values (v_item.class_id, v_o.beneficiary_id, 'active', v_o.id);
          exception when others then
            perform public.log_audit('PAID_BUT_FULL', 'orders', v_o.id::text, v_o.beneficiary_id, jsonb_build_object('class', v_item.class_id));
            insert into public.notifications (user_id, channel, template, payload)
            select u.user_id, 'email', 'ops_paid_but_full', jsonb_build_object('order_id', v_o.id) from public.user_roles u where u.role = 'admin';
          end;
        end if;
      elsif v_item.kind = 'private_credits' then
        insert into public.credit_ledger (user_id, product_id, order_id, delta, reason, balance_after, expires_at)
        values (v_o.beneficiary_id, v_item.product_id, v_o.id, v_item.credits * v_item.quantity, 'purchase',
                public.credit_balance(v_o.beneficiary_id) + v_item.credits * v_item.quantity,
                now() + make_interval(days => coalesce(v_item.validity_days, (public.setting('private.default_credit_validity_days'))::int)))
        on conflict do nothing;
      end if;
    end loop;

    insert into public.learning_events (user_id, event, ref_id) values (v_o.beneficiary_id, 'ORDER_PAID', v_o.id);
    insert into public.notifications (user_id, channel, template, payload, dedupe_key)
    values (v_o.buyer_id, 'email', 'payment_success', jsonb_build_object('order_id', v_o.id, 'number', v_o.number), 'paid:' || v_o.id);
    update public.webhook_events set processed_at = now(), result = 'paid' where id = v_event;
    return 'paid';
  elsif p_status in ('EXPIRED', 'FAILED') then
    if v_o.status = 'pending' then
      update public.orders set status = case when p_status = 'EXPIRED' then 'expired'::public.order_status else 'failed'::public.order_status end where id = v_o.id;
      update public.class_members set status = 'withdrawn', left_at = now() where order_id = v_o.id and status = 'held';
    end if;
    update public.webhook_events set processed_at = now(), result = lower(p_status) where id = v_event;
    return lower(p_status);
  end if;
  update public.webhook_events set processed_at = now(), result = 'ignored' where id = v_event;
  return 'ignored';
end $$;

-- Cron: lepas kursi tertahan yang kedaluwarsa.
create or replace function public.fn_release_expired_holds()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.class_members set status = 'withdrawn', left_at = now()
   where status = 'held' and hold_expires_at < now();
  get diagnostics n = row_count;
  update public.orders set status = 'expired' where status = 'pending' and expires_at < now() - interval '1 day';
  -- kredit kedaluwarsa dicatat agar ledger jujur
  insert into public.credit_ledger (user_id, grant_id, delta, reason, balance_after)
  select g.user_id, g.id, -t.remaining, 'expired', 0
    from public.credit_ledger g
    cross join lateral (select g.delta + coalesce((select sum(c.delta) from public.credit_ledger c where c.grant_id = g.id), 0) as remaining) t
   where g.grant_id is null and g.expires_at < now() and t.remaining > 0;
  return n;
end $$;

-- ---------------------------------------------------------------------------
-- Refund maker-checker (FR-PAY-07)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_request_refund(p_order uuid, p_amount bigint, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_o public.orders;
begin
  if not public.has_any_role(array['admin', 'finance']::public.app_role[]) then perform public.nhw_raise('FORBIDDEN', 'Hanya admin/finance'); end if;
  select * into v_o from public.orders where id = p_order;
  if v_o.status not in ('paid', 'partially_refunded') then perform public.nhw_raise('STATE', 'Order belum dibayar'); end if;
  if p_amount > v_o.total_idr - coalesce((select sum(amount_idr) from public.refunds where order_id = p_order and status in ('approved', 'executed')), 0) then
    perform public.nhw_raise('AMOUNT', 'Nominal melebihi sisa yang dapat direfund');
  end if;
  insert into public.refunds (order_id, amount_idr, reason, requested_by) values (p_order, p_amount, p_reason, auth.uid()) returning id into v_id;
  perform public.log_audit('REFUND_REQUESTED', 'refunds', v_id::text, v_o.beneficiary_id, jsonb_build_object('amount', p_amount, 'reason', p_reason));
  return v_id;
end $$;

create or replace function public.rpc_decide_refund(p_refund uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_r public.refunds;
begin
  if not public.has_role('finance') then perform public.nhw_raise('FORBIDDEN', 'Hanya finance'); end if;
  select * into v_r from public.refunds where id = p_refund for update;
  if v_r.status <> 'requested' then perform public.nhw_raise('STATE', 'Refund sudah diputuskan'); end if;
  if v_r.requested_by = auth.uid() then perform public.nhw_raise('MAKER_CHECKER', 'Penyetuju harus berbeda dari pengaju'); end if;
  update public.refunds set status = case when p_approve then 'approved'::public.refund_status else 'rejected'::public.refund_status end,
         approved_by = auth.uid(), decided_at = now() where id = p_refund;
  perform public.log_audit(case when p_approve then 'REFUND_APPROVED' else 'REFUND_REJECTED' end, 'refunds', p_refund::text, null, '{}'::jsonb);
end $$;

-- Setelah eksekusi di gateway (service role / finance).
create or replace function public.rpc_mark_refund_executed(p_refund uuid, p_gateway_ref text)
returns void language plpgsql security definer set search_path = public as $$
declare v_r public.refunds; v_o public.orders; v_total bigint;
begin
  if auth.uid() is not null and not public.has_role('finance') then perform public.nhw_raise('FORBIDDEN', 'Hanya finance'); end if;
  select * into v_r from public.refunds where id = p_refund for update;
  if v_r.status <> 'approved' then perform public.nhw_raise('STATE', 'Refund belum disetujui'); end if;
  update public.refunds set status = 'executed', executed_at = now(), gateway_ref = p_gateway_ref where id = p_refund;
  select * into v_o from public.orders where id = v_r.order_id;
  select sum(amount_idr) into v_total from public.refunds where order_id = v_o.id and status = 'executed';
  update public.orders set status = case when v_total >= v_o.total_idr then 'refunded'::public.order_status else 'partially_refunded'::public.order_status end
   where id = v_o.id;
  if v_total >= v_o.total_idr then
    update public.class_members set status = 'withdrawn', left_at = now() where order_id = v_o.id and status = 'active';
  end if;
  perform public.log_audit('REFUND_EXECUTED', 'refunds', p_refund::text, v_o.beneficiary_id, jsonb_build_object('ref', p_gateway_ref));
end $$;

-- ---------------------------------------------------------------------------
-- Honor (§7.18) — dihitung dari data tercatat
-- ---------------------------------------------------------------------------
create or replace function public.honor_scheme_for(p_teacher uuid, p_level uuid, p_at date)
returns public.honor_schemes language sql stable security definer set search_path = public as $$
  select * from public.honor_schemes
   where (teacher_id = p_teacher or teacher_id is null) and (level_id = p_level or level_id is null) and effective_from <= p_at
   order by (teacher_id is not null) desc, (level_id is not null) desc, effective_from desc
   limit 1
$$;

create or replace function public.fn_generate_honor_statement(p_teacher uuid, p_month date)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_from timestamptz := date_trunc('month', p_month)::date::timestamp at time zone 'Asia/Jakarta';
  v_to   timestamptz := (date_trunc('month', p_month) + interval '1 month')::date::timestamp at time zone 'Asia/Jakarta';
begin
  if auth.uid() is not null and not public.has_any_role(array['finance', 'admin']::public.app_role[]) then
    perform public.nhw_raise('FORBIDDEN', 'Hanya finance/admin');
  end if;
  insert into public.honor_statements (teacher_id, period_month) values (p_teacher, date_trunc('month', p_month)::date)
  on conflict (teacher_id, period_month) do update set generated_at = now()
  returning id into v_id;
  if (select status from public.honor_statements where id = v_id) not in ('draft', 'disputed') then
    perform public.nhw_raise('LOCKED', 'Laporan honor sudah diproses');
  end if;
  delete from public.honor_lines where statement_id = v_id;

  -- Sesi kelompok selesai
  insert into public.honor_lines (statement_id, kind, ref_id, occurred_at, description, amount_idr)
  select v_id, 'group_session', s.id, s.start_at, c.title, (public.honor_scheme_for(p_teacher, c.level_id, s.start_at::date)).per_group_session_idr
    from public.sessions s join public.classes c on c.id = s.class_id
   where s.teacher_id = p_teacher and c.format = 'group' and s.status = 'completed' and s.start_at >= v_from and s.start_at < v_to;

  -- Sesi privat: selesai, atau peserta batal mendadak/tidak hadir bila skema membayar (§5.4)
  insert into public.honor_lines (statement_id, kind, ref_id, occurred_at, description, amount_idr)
  select v_id, 'private_session', b.id, s.start_at, c.title || ' (' || b.status || ')', sch.per_private_session_idr
    from public.bookings b join public.sessions s on s.id = b.session_id join public.classes c on c.id = b.class_id
    cross join lateral public.honor_scheme_for(p_teacher, c.level_id, s.start_at::date) sch
   where b.teacher_id = p_teacher and s.start_at >= v_from and s.start_at < v_to
     and (b.status = 'completed' or (b.status in ('cancelled_late', 'no_show_learner') and sch.pay_learner_late_cancel));

  -- Setoran dinilai & ujian
  insert into public.honor_lines (statement_id, kind, ref_id, occurred_at, description, amount_idr)
  select v_id, case when a.is_exam then 'exam' else 'review' end, r.id, r.reviewed_at, coalesce(a.title, 'Setoran bebas'),
         case when a.is_exam then sch.per_exam_idr else sch.per_review_idr end
    from public.recitation_reviews r
    join public.recitation_submissions s on s.id = r.submission_id
    join public.classes c on c.id = s.class_id
    left join public.assignments a on a.id = s.assignment_id
    cross join lateral public.honor_scheme_for(p_teacher, c.level_id, r.reviewed_at::date) sch
   where r.reviewer_id = p_teacher and r.reviewed_at >= v_from and r.reviewed_at < v_to;

  update public.honor_statements set status = 'draft',
         total_idr = coalesce((select sum(amount_idr) from public.honor_lines where statement_id = v_id), 0)
                   + coalesce((select sum(amount_idr) from public.honor_adjustments where statement_id = v_id and approved_by is not null), 0)
   where id = v_id;
  return v_id;
end $$;

-- draft → teacher_review → (disputed) → approved → paid (FR-HON-03)
create or replace function public.rpc_honor_transition(p_statement uuid, p_to public.honor_status, p_note text default null, p_paid_ref text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_s public.honor_statements; ok boolean;
begin
  select * into v_s from public.honor_statements where id = p_statement for update;
  ok := case
    when v_s.status = 'draft' and p_to = 'teacher_review' then public.has_any_role(array['finance', 'admin']::public.app_role[])
    when v_s.status = 'teacher_review' and p_to in ('approved', 'disputed') and v_s.teacher_id = auth.uid() then true   -- pengajar mereview
    when v_s.status = 'teacher_review' and p_to = 'approved' then false
    when v_s.status = 'disputed' and p_to = 'draft' then public.has_role('finance')
    when v_s.status in ('teacher_review', 'approved') and p_to = 'paid' then public.has_role('finance') and v_s.reviewed_at is not null and v_s.approved_by is not null
    else false end;
  -- Persetujuan akhir oleh finance setelah pengajar mengonfirmasi
  if v_s.status = 'teacher_review' and p_to = 'approved' and v_s.teacher_id = auth.uid() then
    update public.honor_statements set reviewed_at = now(), teacher_note = p_note where id = p_statement;
    return;
  end if;
  if v_s.status = 'teacher_review' and p_to = 'approved' and public.has_role('finance') and v_s.reviewed_at is not null then
    update public.honor_statements set status = 'approved', approved_by = auth.uid(), approved_at = now() where id = p_statement;
    perform public.log_audit('HONOR_APPROVED', 'honor_statements', p_statement::text, v_s.teacher_id, jsonb_build_object('total', v_s.total_idr));
    return;
  end if;
  if not ok then perform public.nhw_raise('FORBIDDEN', 'Transisi honor tidak diizinkan'); end if;
  update public.honor_statements set status = p_to,
         teacher_note = case when p_to = 'disputed' then p_note else teacher_note end,
         paid_at = case when p_to = 'paid' then now() end, paid_ref = case when p_to = 'paid' then p_paid_ref else paid_ref end
   where id = p_statement;
  perform public.log_audit('HONOR_' || upper(p_to::text), 'honor_statements', p_statement::text, v_s.teacher_id, jsonb_build_object('note', p_note));
end $$;

create or replace function public.rpc_honor_adjust(p_statement uuid, p_amount bigint, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.has_any_role(array['finance', 'admin']::public.app_role[]) then perform public.nhw_raise('FORBIDDEN', 'Hanya finance/admin'); end if;
  if (select status from public.honor_statements where id = p_statement) not in ('draft', 'disputed') then
    perform public.nhw_raise('LOCKED', 'Laporan honor sudah dikunci');
  end if;
  insert into public.honor_adjustments (statement_id, amount_idr, reason, requested_by) values (p_statement, p_amount, p_reason, auth.uid()) returning id into v_id;
  perform public.log_audit('HONOR_ADJUST_REQUESTED', 'honor_adjustments', v_id::text, null, jsonb_build_object('amount', p_amount, 'reason', p_reason));
  return v_id;
end $$;

create or replace function public.rpc_honor_adjust_approve(p_adjustment uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_a public.honor_adjustments;
begin
  if not public.has_role('finance') then perform public.nhw_raise('FORBIDDEN', 'Hanya finance'); end if;
  select * into v_a from public.honor_adjustments where id = p_adjustment for update;
  if v_a.requested_by = auth.uid() then perform public.nhw_raise('MAKER_CHECKER', 'Penyetuju harus berbeda dari pengaju'); end if;
  update public.honor_adjustments set approved_by = auth.uid(), approved_at = now() where id = p_adjustment;
  update public.honor_statements set total_idr = total_idr + v_a.amount_idr where id = v_a.statement_id;
  perform public.log_audit('HONOR_ADJUST_APPROVED', 'honor_adjustments', p_adjustment::text, null, '{}'::jsonb);
end $$;

-- ---------------------------------------------------------------------------
-- Pesan peserta ↔ pengajar (FR-COM-02; §11.2 tidak ada pesan antar peserta)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_send_message(p_learner uuid, p_teacher uuid, p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_thread uuid; v_id uuid;
begin
  if auth.uid() = p_learner then
    if not public.account_active() then perform public.nhw_raise('ACCOUNT_NOT_ACTIVE', 'Akun belum aktif'); end if;
  elsif auth.uid() <> p_teacher then
    perform public.nhw_raise('FORBIDDEN', 'Pesan hanya antara peserta dan pengajarnya');
  end if;
  if not public.teaches_learner(p_learner, p_teacher) then
    perform public.nhw_raise('FORBIDDEN', 'Pengajar ini tidak mengajar peserta tersebut');
  end if;
  insert into public.message_threads (learner_id, teacher_id) values (p_learner, p_teacher)
  on conflict (learner_id, teacher_id) do update set last_message_at = now() returning id into v_thread;
  update public.message_threads set last_message_at = now() where id = v_thread;
  insert into public.messages (thread_id, sender_id, body) values (v_thread, auth.uid(), p_body) returning id into v_id;
  insert into public.notifications (user_id, channel, template, payload)
  values (case when auth.uid() = p_learner then p_teacher else p_learner end, 'in_app', 'message_new', jsonb_build_object('thread_id', v_thread));
  return v_id;
end $$;

-- Ringkasan untuk wali (O7: ringkasan otomatis; salinan penuh atas permintaan)
create or replace function public.rpc_guardian_message_summary(p_minor uuid)
returns table (teacher_name text, messages_7d bigint, last_message_at timestamptz)
language sql stable security definer set search_path = public as $$
  select tp.display_name, count(m.id) filter (where m.created_at > now() - interval '7 days'), t.last_message_at
    from public.message_threads t
    join public.teacher_profiles tp on tp.user_id = t.teacher_id
    left join public.messages m on m.thread_id = t.id
   where t.learner_id = p_minor and public.is_guardian_of(p_minor)
   group by tp.display_name, t.last_message_at
$$;

-- ---------------------------------------------------------------------------
-- Retensi (§12.3, AC: job retensi menghapus rekaman & mencatat hasil)
-- ---------------------------------------------------------------------------
create or replace function public.svc_retention_candidates(p_limit int default 500)
returns table (submission_id uuid, audio_path text, category text)
language sql stable security definer set search_path = public as $$
  select s.id, s.audio_path, case when p.account_type = 'minor' then 'recitation_minor' else 'recitation_adult' end
    from public.recitation_submissions s
    join public.profiles p on p.id = s.user_id
    join public.class_members m on m.class_id = s.class_id and m.user_id = s.user_id
   where s.audio_path is not null and s.audio_purged_at is null
     and (not s.keep_as_portfolio or p.account_type = 'minor')
     and m.status in ('completed', 'withdrawn', 'transferred')
     and coalesce(m.left_at, (select max(decided_at) from public.level_results r where r.class_id = s.class_id and r.learner_id = s.user_id))
         < now() - make_interval(days => case when p.account_type = 'minor'
                                              then (public.setting('retention.recitation_minor_days'))::int
                                              else (public.setting('retention.recitation_adult_days'))::int end)
   limit p_limit
$$;

create or replace function public.svc_mark_purged(p_ids uuid[], p_category text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.recitation_submissions set audio_purged_at = now(), audio_path = null where id = any (p_ids);
  insert into public.retention_runs (category, purged, details) values (p_category, coalesce(array_length(p_ids, 1), 0), jsonb_build_object('ids', p_ids));
  insert into public.audit_events (actor_id, action, entity, metadata)
  values (null, 'RETENTION_PURGE', p_category, jsonb_build_object('count', coalesce(array_length(p_ids, 1), 0)));
end $$;

-- ---------------------------------------------------------------------------
-- SLA koreksi: pengingat & eskalasi (FR-STR-08, FR-PLC-02) — dipanggil cron
-- ---------------------------------------------------------------------------
create or replace function public.fn_sla_sweep()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  -- pengingat ke pengajar 12 jam sebelum tenggat
  insert into public.notifications (user_id, channel, template, payload, dedupe_key)
  select c.teacher_id, 'email', 'review_reminder', jsonb_build_object('submission_id', s.id), 'remind:' || s.id
    from public.recitation_submissions s join public.classes c on c.id = s.class_id
   where s.status = 'submitted' and s.due_review_at between now() and now() + interval '12 hours'
  on conflict (dedupe_key) do nothing;
  -- eskalasi ke musyrif bila terlewat
  insert into public.notifications (user_id, channel, template, payload, dedupe_key)
  select tp.supervisor_id, 'email', 'review_overdue', jsonb_build_object('submission_id', s.id), 'overdue:' || s.id
    from public.recitation_submissions s join public.classes c on c.id = s.class_id
    join public.teacher_profiles tp on tp.user_id = c.teacher_id
   where s.status = 'submitted' and s.due_review_at < now() and tp.supervisor_id is not null
  on conflict (dedupe_key) do nothing;
  get diagnostics n = row_count;
  -- pengingat sesi H-1 dan 1 jam (FR-COM-05)
  insert into public.notifications (user_id, channel, template, payload, dedupe_key, send_after)
  select m.user_id, 'whatsapp', 'session_reminder', jsonb_build_object('session_id', s.id, 'when', w.label),
         'sess:' || s.id || ':' || m.user_id || ':' || w.label, s.start_at - w.lead
    from public.sessions s
    join public.class_members m on m.class_id = s.class_id and m.status = 'active'
    cross join (values ('h-1', interval '24 hours'), ('1h', interval '1 hour')) as w(label, lead)
   where s.status = 'scheduled' and s.start_at between now() and now() + interval '25 hours'
  on conflict (dedupe_key) do nothing;
  return n;
end $$;

-- ---------------------------------------------------------------------------
-- Laporan agregat (FR-RPT-01..03; FR-RPT-05 tanpa data individual)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_report_funnel(p_from timestamptz, p_to timestamptz)
returns table (step text, users bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya admin'); end if;
  return query
  with s as (select distinct user_id from public.learning_events where event = 'SIGNED_UP' and occurred_at between p_from and p_to)
  select '1. Daftar', count(*) from s
  union all select '2. Tes penempatan dikirim', count(distinct e.user_id) from public.learning_events e join s using (user_id) where e.event = 'PLACEMENT_SUBMITTED'
  union all select '3. Bayar', count(distinct e.user_id) from public.learning_events e join s using (user_id) where e.event = 'ORDER_PAID'
  union all select '4. Sesi pertama', count(distinct a.user_id) from public.attendance a join s using (user_id) where a.status in ('present', 'late')
  order by 1;
end $$;

create or replace function public.rpc_report_operations()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_any_role(array['admin', 'musyrif']::public.app_role[]) then perform public.nhw_raise('FORBIDDEN', 'Tidak berwenang'); end if;
  return jsonb_build_object(
    'fill_rate', (select round(100.0 * avg(filled::numeric / capacity), 1) from (
        select c.capacity, (select count(*) from public.class_members m where m.class_id = c.id and m.status in ('active', 'completed')) filled
          from public.classes c where c.format = 'group' and c.status in ('confirmed', 'running', 'completed')) t),
    'not_met_pct', (select round(100.0 * count(*) filter (where status = 'not_met') / nullif(count(*) filter (where status <> 'draft'), 0), 1)
                      from public.classes where format = 'group'),
    'review_sla_pct', (select round(100.0 * count(*) filter (where r.reviewed_at <= s.due_review_at) / nullif(count(*), 0), 1)
                         from public.recitation_reviews r join public.recitation_submissions s on s.id = r.submission_id
                        where r.reviewed_at > now() - interval '30 days'),
    'overdue_reviews', (select count(*) from public.recitation_submissions where status = 'submitted' and due_review_at < now()),
    'teacher_sla', (select coalesce(jsonb_agg(t), '[]'::jsonb) from (
        select tp.display_name as teacher, tp.user_id,
               count(r.id) as reviewed_30d,
               round(100.0 * count(*) filter (where r.reviewed_at <= s.due_review_at) / nullif(count(r.id), 0), 1) as sla_pct,
               (select count(*) from public.recitation_submissions s2 join public.classes c2 on c2.id = s2.class_id
                 where c2.teacher_id = tp.user_id and s2.status = 'submitted' and s2.due_review_at < now()) as overdue,
               (select round(avg(rating), 2) from public.satisfaction_surveys sv where sv.teacher_id = tp.user_id) as satisfaction
          from public.teacher_profiles tp
          left join public.recitation_reviews r on r.reviewer_id = tp.user_id and r.reviewed_at > now() - interval '30 days'
          left join public.recitation_submissions s on s.id = r.submission_id
         where tp.status = 'active' and (public.is_ops() or tp.supervisor_id = auth.uid())
         group by tp.user_id, tp.display_name) t)
  );
end $$;

create or replace function public.rpc_report_learning()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya admin'); end if;
  return jsonb_build_object(
    'level_pass_first_try_pct', (select round(100.0 * count(*) filter (where r.passed) / nullif(count(*), 0), 1)
                                   from public.level_results r join public.level_exams e on e.id = r.exam_id where e.attempt = 1),
    'week4_retention_pct', (select round(100.0 * count(distinct a.user_id) filter (where a.status in ('present', 'late')) / nullif(count(distinct m.user_id), 0), 1)
                              from public.class_members m
                              join public.classes c on c.id = m.class_id and c.format = 'group'
                              left join public.sessions s on s.class_id = c.id and s.start_at between c.starts_on + 21 and c.starts_on + 28
                              left join public.attendance a on a.session_id = s.id and a.user_id = m.user_id
                             where c.starts_on <= current_date - 28),
    'certificates', (select count(*) from public.certificates where revoked_at is null)
  );
end $$;
