-- =============================================================================
-- 0031 MVP silabus dewasa (docs/PLAN_MVP_Silabus_Dewasa.md): fitur di luar silabus dimatikan, bukan dihapus.
--  feature.memorization  = false → pelacak hafalan tidak bisa diubah (target hafalan tetap dinilai di uji capaian)
--  feature.private_group = false → privat hanya 1-1; tidak ada paket keluarga, kelas instansi, atau kode gabung
--  Privat 1-1 terikat kelas silabus: paket ber-level hanya bisa dipakai untuk level itu.
--  Harga bawaan per pertemuan: kelompok Rp50.000, privat Rp75.000.
--  Pasangan di aplikasi: src/lib/features.ts.
-- =============================================================================
insert into public.policy_settings (key, value, description) values
  ('feature.memorization', 'false', 'Pelacak hafalan per surat/doa. Nonaktif = target hafalan hanya dinilai di uji capaian. Tampilannya juga perlu NEXT_PUBLIC_MEMORIZATION_ENABLED=true'),
  ('feature.private_group', 'false', 'Privat untuk lebih dari satu orang (keluarga, instansi, kode gabung). Tampilannya juga perlu NEXT_PUBLIC_PRIVATE_GROUP_ENABLED=true'),
  ('pricing.group_per_session', '50000', 'Harga bawaan kelas kelompok per pertemuan (Rp)'),
  ('pricing.private_per_session', '75000', 'Harga bawaan privat 1-1 per pertemuan (Rp)')
on conflict (key) do nothing;

create or replace function public.fn_require_feature(p_key text, p_message text)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.feature_on(p_key) then perform public.nhw_raise('FEATURE_OFF', p_message); end if;
end $$;
revoke execute on function public.fn_require_feature(text, text) from public, anon, authenticated;

do $$
declare d text; n text; r record;
begin
  for r in select * from (values
    ('public.rpc_set_memorization_status(uuid,uuid,text,text)',
     E'\nbegin\n', E'\nbegin\n  perform public.fn_require_feature(''feature.memorization'', ''Pelacak hafalan sedang dinonaktifkan'');\n'),
    ('public.rpc_link_submission_item(uuid,uuid)',
     E'\nbegin\n', E'\nbegin\n  perform public.fn_require_feature(''feature.memorization'', ''Pelacak hafalan sedang dinonaktifkan'');\n'),
    ('public.rpc_join_private_by_code(text,uuid)',
     E'\nbegin\n', E'\nbegin\n  perform public.fn_require_feature(''feature.private_group'', ''Gabung kelas dengan kode sedang dinonaktifkan'');\n'),
    ('public.rpc_admin_create_private_class(text,uuid,uuid,text,integer,public.segment,public.learning_group,jsonb,date,integer,text)',
     E'\nbegin\n', E'\nbegin\n  perform public.fn_require_feature(''feature.private_group'', ''Kelas instansi sedang dinonaktifkan'');\n'),
    ('public.rpc_book_private(uuid,uuid,uuid,timestamptz,integer,integer,uuid,uuid[])',
     E'    v_cap := v_pr.max_participants;\n',
     E'    v_cap := v_pr.max_participants;\n    if v_cap > 1 then perform public.fn_require_feature(''feature.private_group'', ''Paket privat untuk beberapa peserta sedang dinonaktifkan''); end if;\n'),
    -- Dicek pada grant yang benar-benar dipakai, sehingga booking tanpa memilih paket pun tidak lolos
    ('public.rpc_book_private(uuid,uuid,uuid,timestamptz,integer,integer,uuid,uuid[])',
     E'    insert into public.bookings (learner_id',
     E'    if exists (select 1 from public.credit_ledger g join public.products p on p.id = g.product_id\n                where g.id = v_grant and p.level_id is not null and p.level_id <> p_level) then\n      perform public.nhw_raise(''WRONG_LEVEL'', ''Paket privat ini untuk kelas lain'');\n    end if;\n    insert into public.bookings (learner_id')
  ) as x(fn, old, new) loop
    d := replace(pg_get_functiondef(r.fn::regprocedure), E'\r\n', E'\n');
    n := replace(d, r.old, r.new);
    if n = d then raise exception 'patch % gagal', r.fn; end if;
    execute n;
  end loop;
end $$;

-- Nama program mengikuti silabus final (hanya bila belum disunting admin)
update public.programs set title = 'Agama Islam' where slug = 'pai' and title = 'Pendidikan Agama Islam';
update public.programs set summary = 'Akidah, fiqh, akhlak, muamalah, dan doa harian.'
 where slug = 'pai' and summary = 'Akidah, ibadah, akhlak, muamalah, hafalan, dan doa harian.';

-- =============================================================================
-- Pembayaran manual & privat tanpa kredit
--  payment.mode = manual → order menunggu konfirmasi admin/keuangan (rpc_confirm_manual_payment); tidak ada gateway.
--  feature.private_credits = false → privat: pesan kelas → bayar → admin menetapkan pengajar & jadwal
--  (rpc_admin_open_private_class). Tidak ada saldo kredit maupun booking mandiri.
-- =============================================================================
insert into public.policy_settings (key, value, description) values
  ('feature.private_credits', 'false', 'Saldo kredit & booking mandiri untuk privat. Nonaktif = admin yang menjadwalkan setelah pembayaran. Tampilannya juga perlu NEXT_PUBLIC_PRIVATE_CREDITS_ENABLED=true'),
  ('payment.mode', '"manual"', 'Cara bayar: "manual" (transfer, dikonfirmasi admin) atau "gateway" (Xendit)'),
  ('payment.manual_hold_hours', '24', 'Lama kursi ditahan sambil menunggu konfirmasi pembayaran manual (jam)'),
  ('payment.manual_instructions', '""', 'Petunjuk transfer yang tampil ke peserta, mis. nama bank & nomor rekening. Kosong = peserta meminta nomor rekening ke admin lewat WhatsApp')
on conflict (key) do nothing;
update public.policy_settings set value = 'false' where key = 'payment.bypass';

alter table public.classes add column if not exists source_order_id uuid references public.orders (id);
create unique index if not exists classes_source_order_key on public.classes (source_order_id) where source_order_id is not null;

do $$
declare d text; n text; r record;
begin
  for r in select * from (values
    ('public.rpc_book_private(uuid,uuid,uuid,timestamptz,integer,integer,uuid,uuid[])',
     E'\nbegin\n', E'\nbegin\n  perform public.fn_require_feature(''feature.private_credits'', ''Jadwal privat diatur admin setelah pembayaran dikonfirmasi'');\n'),
    ('public.rpc_create_order(uuid,uuid,uuid,text)',
     E'\nbegin\n', E'\nbegin\n  if public.setting(''payment.mode'') #>> ''{}'' = ''manual'' then v_hold := (public.setting(''payment.manual_hold_hours''))::int * 60; end if;\n'),
    ('public.svc_apply_payment(text,jsonb,text,text,text,text,bigint)',
     E'elsif v_item.kind = ''private_credits'' then', E'elsif v_item.kind = ''private_credits'' and public.feature_on(''feature.private_credits'') then'),
    ('public.svc_apply_payment(text,jsonb,text,text,text,text,bigint)',
     E'values (v_o.id, ''xendit'', p_gateway_ref', E'values (v_o.id, v_o.gateway, p_gateway_ref')
  ) as x(fn, old, new) loop
    d := replace(pg_get_functiondef(r.fn::regprocedure), E'\r\n', E'\n');
    n := replace(d, r.old, r.new);
    if n = d then raise exception 'patch % gagal', r.fn; end if;
    execute n;
  end loop;
end $$;

-- Admin/keuangan menandai transfer sudah diterima. Order kedaluwarsa tetap bisa dikonfirmasi (transfer terlambat dicatat).
create or replace function public.rpc_confirm_manual_payment(p_order uuid, p_note text default null)
returns text language plpgsql security definer set search_path = public as $$
declare v_o public.orders; v_ref text; v_result text;
begin
  if not public.has_any_role(array['admin', 'finance']::public.app_role[]) then
    perform public.nhw_raise('FORBIDDEN', 'Hanya admin atau keuangan');
  end if;
  select * into v_o from public.orders where id = p_order for update;
  if not found then perform public.nhw_raise('NOT_FOUND', 'Order tidak ditemukan'); end if;
  if v_o.status not in ('pending', 'expired') then perform public.nhw_raise('BAD_STATE', 'Order ini tidak menunggu pembayaran'); end if;
  if auth.uid() in (v_o.buyer_id, v_o.beneficiary_id) then
    perform public.nhw_raise('SELF_APPROVAL', 'Pembayaran Anda sendiri harus dikonfirmasi petugas lain');
  end if;
  v_ref := 'manual-' || v_o.id;
  update public.orders set gateway = 'manual', gateway_ref = v_ref where id = v_o.id;
  v_result := public.svc_apply_payment(v_ref, jsonb_build_object('confirmed_by', auth.uid(), 'note', nullif(trim(p_note), '')),
                                       v_ref, 'PAID', 'MANUAL', null, v_o.total_idr);
  if v_result <> 'paid' then perform public.nhw_raise('PAYMENT', 'Pembayaran gagal dicatat (' || v_result || ')'); end if;
  perform public.log_audit('MANUAL_PAYMENT_CONFIRMED', 'orders', v_o.id::text, v_o.beneficiary_id,
                           jsonb_build_object('total_idr', v_o.total_idr, 'note', nullif(trim(p_note), '')));
  return v_result;
end $$;

-- Privat 1-1 dari order lunas: sesi & rencana materi mengikuti kelas silabus yang dibeli.
create or replace function public.rpc_admin_open_private_class(p_order uuid, p_teacher uuid, p_schedule jsonb, p_starts date)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_o public.orders; v_i record; v_p public.profiles; v_id uuid; n int;
begin
  if not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya admin'); end if;
  select * into v_o from public.orders where id = p_order for update;
  if not found or v_o.status <> 'paid' then perform public.nhw_raise('BAD_STATE', 'Order belum lunas'); end if;
  if exists (select 1 from public.classes where source_order_id = p_order) then
    perform public.nhw_raise('ALREADY', 'Kelas privat untuk order ini sudah dibuat');
  end if;
  select p.id, p.level_id, p.credits * i.quantity as sessions, p.max_participants, l.title into v_i
    from public.order_items i join public.products p on p.id = i.product_id join public.levels l on l.id = p.level_id
   where i.order_id = p_order and p.kind = 'private_credits' limit 1;
  if not found then perform public.nhw_raise('BAD_INPUT', 'Order ini bukan privat untuk kelas silabus'); end if;
  if jsonb_typeof(p_schedule) is distinct from 'array' or jsonb_array_length(p_schedule) = 0 then
    perform public.nhw_raise('BAD_INPUT', 'Isi minimal satu jadwal mingguan');
  end if;
  if p_starts is null or p_starts < current_date then perform public.nhw_raise('BAD_INPUT', 'Tanggal mulai tidak valid'); end if;
  select * into v_p from public.profiles where id = v_o.beneficiary_id;
  insert into public.classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota, status,
                              schedule, starts_on, session_count, owner_user_id, private_product_id, source_order_id, created_by)
  values ('Privat ' || v_i.title || ' — ' || v_p.full_name, v_i.level_id, 'private', public.learner_segment(v_p.id), v_p.learning_group, p_teacher, 1, 1, 'draft',
          p_schedule, p_starts, v_i.sessions, v_p.id, v_i.id, p_order, auth.uid())
  returning id into v_id;
  update public.classes set status = 'open' where id = v_id;
  n := public.fn_generate_sessions(v_id);
  update public.classes set status = 'confirmed' where id = v_id;
  insert into public.class_members (class_id, user_id, status, enrolled_by, order_id) values (v_id, v_p.id, 'active', auth.uid(), p_order);
  perform public.log_audit('PRIVATE_CLASS_CREATED', 'classes', v_id::text, v_p.id, jsonb_build_object('order', p_order, 'sessions', n));
  return v_id;
end $$;
revoke execute on function public.rpc_confirm_manual_payment(uuid, text), public.rpc_admin_open_private_class(uuid, uuid, jsonb, date) from public, anon;
grant execute on function public.rpc_confirm_manual_payment(uuid, text), public.rpc_admin_open_private_class(uuid, uuid, jsonb, date) to authenticated, service_role;
