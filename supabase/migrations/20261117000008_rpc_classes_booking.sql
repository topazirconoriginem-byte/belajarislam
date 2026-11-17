-- =============================================================================
-- 0008 RPC: kelayakan, kapasitas, siklus kelas, sesi, substitusi, booking privat, presensi
-- PRD §5.3–5.5, §7.4–7.6, AC "Kelas & Booking"
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Aturan penugasan pengajar (§5.5) — satu fungsi untuk kelas & booking
-- ---------------------------------------------------------------------------
create or replace function public.teacher_gender(p_teacher uuid)
returns public.learning_group language sql stable security definer set search_path = public as $$
  select learning_group from public.profiles where id = p_teacher
$$;

create or replace function public.check_teacher_assignment(
  p_teacher uuid, p_format public.class_format, p_segment public.segment, p_group public.learning_group
) returns void language plpgsql stable security definer set search_path = public as $$
declare
  v_tp public.teacher_profiles;
  v_same boolean;
begin
  select * into v_tp from public.teacher_profiles where user_id = p_teacher;
  if not found or v_tp.status <> 'active' then
    perform public.nhw_raise('TEACHER_INACTIVE', 'Pengajar tidak aktif');
  end if;
  if p_segment = 'minor' and not v_tp.can_teach_minors then
    perform public.nhw_raise('TEACHER_NO_SAFEGUARDING', 'Pengajar belum lulus pelatihan safeguarding untuk peserta remaja');
  end if;
  v_same := case
    when p_format = 'private' then (public.setting('assignment.same_gender_private'))::boolean
    when p_segment = 'minor'  then (public.setting('assignment.same_gender_minor'))::boolean
    else (public.setting('assignment.same_gender_adult_group'))::boolean end;
  if v_same and public.teacher_gender(p_teacher) is distinct from p_group then
    perform public.nhw_raise('ASSIGNMENT_RULE', 'Aturan penugasan: pengajar harus sesama jenis untuk kelas/sesi ini');
  end if;
end $$;

-- Kelayakan peserta untuk kelas: segmen usia & kelompok belajar (§5.3 remaja-dewasa tidak dicampur)
create or replace function public.check_learner_fits_class(p_learner uuid, p_class uuid)
returns void language plpgsql stable security definer set search_path = public as $$
declare
  v_p public.profiles;
  v_c public.classes;
  v_age int;
begin
  select * into v_p from public.profiles where id = p_learner;
  select * into v_c from public.classes where id = p_class;
  if v_p.status <> 'active' or v_p.birth_year_month is null then
    perform public.nhw_raise('ACCOUNT_NOT_ACTIVE', 'Akun peserta belum aktif (lengkapi profil atau tunggu persetujuan wali)');
  end if;
  v_age := public.age_years(v_p.birth_year_month);
  if (v_c.segment = 'minor') <> (v_age < 18) then
    perform public.nhw_raise('SEGMENT_MISMATCH', 'Kelas ini untuk segmen ' || case when v_c.segment = 'minor' then 'remaja' else 'dewasa' end);
  end if;
  if v_p.learning_group is distinct from v_c.learning_group then
    perform public.nhw_raise('GROUP_MISMATCH', 'Kelompok belajar kelas tidak sesuai');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Kapasitas: trigger mengunci baris kelas lalu menghitung kursi hidup (AC: tidak melebihi kapasitas)
-- ---------------------------------------------------------------------------
create or replace function public.enforce_class_capacity()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_cap int;
  v_used int;
begin
  if new.status not in ('held', 'active') then return new; end if;
  if tg_op = 'UPDATE' and old.status in ('held', 'active') and old.class_id = new.class_id then return new; end if;

  select capacity into v_cap from public.classes where id = new.class_id for update;
  select count(*) into v_used from public.class_members
   where class_id = new.class_id and id <> new.id
     and (status = 'active' or (status = 'held' and hold_expires_at > now()));
  if v_used >= v_cap then
    perform public.nhw_raise('CLASS_FULL', 'Kelas penuh');
  end if;
  return new;
end $$;

create trigger class_members_capacity before insert or update of status, class_id on public.class_members
  for each row execute function public.enforce_class_capacity();

-- ---------------------------------------------------------------------------
-- Siklus hidup kelas (§5.3, FR-CLS-03)
-- ---------------------------------------------------------------------------
create or replace function public.enforce_class_transition()
returns trigger language plpgsql as $$
declare ok boolean;
begin
  if new.status = old.status then return new; end if;
  ok := case old.status
    when 'draft'     then new.status in ('open', 'cancelled')
    when 'open'      then new.status in ('confirmed', 'not_met', 'cancelled', 'draft')
    when 'confirmed' then new.status in ('running', 'cancelled')
    when 'running'   then new.status in ('completed', 'cancelled')
    when 'not_met'   then new.status in ('open', 'cancelled')   -- dijadwal ulang / dibatalkan (refund)
    else false end;
  if not ok then
    raise exception 'NHW_BAD_TRANSITION: % → % tidak diizinkan', old.status, new.status using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger classes_transition before update of status on public.classes
  for each row execute function public.enforce_class_transition();

create or replace function public.validate_class_row()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.teacher_id <> old.teacher_id or new.segment <> old.segment or new.learning_group <> old.learning_group then
    perform public.check_teacher_assignment(new.teacher_id, new.format, new.segment, new.learning_group);
  end if;
  if new.format = 'group' and new.capacity > (public.setting('group_class.max_capacity'))::int then
    perform public.nhw_raise('CAPACITY', 'Kapasitas melebihi batas kebijakan');
  end if;
  return new;
end $$;
create trigger classes_validate before insert or update on public.classes
  for each row execute function public.validate_class_row();

-- Admin mengubah status kelas dengan alasan tercatat.
create or replace function public.rpc_set_class_status(p_class uuid, p_status public.class_status, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_old public.class_status;
begin
  if not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya admin'); end if;
  select status into v_old from public.classes where id = p_class for update;
  if p_status = 'confirmed' and (select count(*) from public.class_members where class_id = p_class and status = 'active')
       < (select min_quota from public.classes where id = p_class) then
    perform public.nhw_raise('QUOTA', 'Kuota minimum belum terpenuhi');
  end if;
  update public.classes set status = p_status, status_reason = coalesce(p_reason, status_reason) where id = p_class;
  if p_status = 'cancelled' then
    update public.sessions set status = 'cancelled', cancel_reason = p_reason where class_id = p_class and status = 'scheduled';
  end if;
  if p_status = 'open' and v_old = 'draft' then
    perform public.fn_generate_sessions(p_class);
  end if;
  perform public.log_audit('CLASS_STATUS_CHANGED', 'classes', p_class::text, null,
                           jsonb_build_object('from', v_old, 'to', p_status, 'reason', p_reason));
end $$;

-- Cron: kuota tidak terpenuhi pada batas waktu → NOT_MET; kuota terpenuhi → CONFIRMED (AC).
create or replace function public.fn_check_quota_deadlines()
returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in
    select c.id, c.min_quota, c.status,
           (select count(*) from public.class_members m where m.class_id = c.id and m.status = 'active') as filled
      from public.classes c
     where c.format = 'group' and c.status = 'open' and c.quota_deadline is not null and c.quota_deadline <= now()
     for update of c
  loop
    if r.filled >= r.min_quota then
      update public.classes set status = 'confirmed' where id = r.id;
      perform public.log_audit('CLASS_CONFIRMED', 'classes', r.id::text, null, jsonb_build_object('filled', r.filled));
    else
      update public.classes set status = 'not_met', status_reason = 'Kuota minimum tidak terpenuhi pada batas waktu' where id = r.id;
      perform public.log_audit('CLASS_NOT_MET', 'classes', r.id::text, null, jsonb_build_object('filled', r.filled, 'min', r.min_quota));
      insert into public.notifications (user_id, channel, template, payload, dedupe_key)
      select m.user_id, 'email', 'class_not_met', jsonb_build_object('class_id', r.id), 'not_met:' || r.id || ':' || m.user_id
        from public.class_members m where m.class_id = r.id and m.status = 'active'
      on conflict (dedupe_key) do nothing;
    end if;
    n := n + 1;
  end loop;
  -- Kelas confirmed yang sesi pertamanya sudah mulai → running; semua sesi lewat → completed
  update public.classes c set status = 'running'
   where c.status = 'confirmed' and exists (select 1 from public.sessions s where s.class_id = c.id and s.start_at <= now() and s.status <> 'cancelled');
  return n;
end $$;

-- ---------------------------------------------------------------------------
-- Generator sesi dari jadwal berulang (FR-CLS-07). Libur nasional dilewati.
-- ---------------------------------------------------------------------------
create or replace function public.fn_generate_sessions(p_class uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_c public.classes;
  v_day date;
  v_slot jsonb;
  v_start timestamptz;
  n int := 0;
begin
  select * into v_c from public.classes where id = p_class;
  if v_c.format <> 'group' or v_c.starts_on is null or v_c.ends_on is null then return 0; end if;
  v_day := v_c.starts_on;
  while v_day <= v_c.ends_on loop
    if not exists (select 1 from public.holidays where day = v_day) then
      for v_slot in select * from jsonb_array_elements(v_c.schedule) loop
        if (v_slot->>'weekday')::int = extract(dow from v_day)::int then
          v_start := (v_day + (v_slot->>'time')::time) at time zone v_c.schedule_timezone;
          if not exists (select 1 from public.sessions where class_id = p_class and start_at = v_start) then
            insert into public.sessions (class_id, teacher_id, start_at, end_at)
            values (p_class, v_c.teacher_id, v_start, v_start + make_interval(mins => coalesce((v_slot->>'minutes')::int, 90)));
            n := n + 1;
          end if;
        end if;
      end loop;
    end if;
    v_day := v_day + 1;
  end loop;
  if v_c.quota_deadline is null then
    update public.classes set quota_deadline = (select min(start_at) from public.sessions where class_id = p_class)
                                               - make_interval(days => (public.setting('group_class.quota_deadline_days'))::int)
     where id = p_class;
  end if;
  return n;
exception when exclusion_violation then
  perform public.nhw_raise('TEACHER_OVERLAP', 'Jadwal bertumpuk dengan sesi lain pengajar ini');
  return 0;
end $$;

-- Substitusi pengajar (FR-CLS-05) dengan jejak audit.
create or replace function public.rpc_substitute_teacher(p_session uuid, p_teacher uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare v_s public.sessions; v_c public.classes;
begin
  if not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya admin'); end if;
  if coalesce(trim(p_reason), '') = '' then perform public.nhw_raise('REASON', 'Alasan wajib diisi'); end if;
  select * into v_s from public.sessions where id = p_session for update;
  select * into v_c from public.classes where id = v_s.class_id;
  perform public.check_teacher_assignment(p_teacher, v_c.format, v_c.segment, v_c.learning_group);
  begin
    update public.sessions set teacher_id = p_teacher,
           substitute_for = case when p_teacher = v_c.teacher_id then null else v_c.teacher_id end
     where id = p_session;
  exception when exclusion_violation then
    perform public.nhw_raise('TEACHER_OVERLAP', 'Pengajar pengganti memiliki sesi bertumpuk');
  end;
  perform public.log_audit('SESSION_SUBSTITUTED', 'sessions', p_session::text, null,
                           jsonb_build_object('from', v_s.teacher_id, 'to', p_teacher, 'reason', p_reason));
end $$;

-- Enrollment manual oleh admin (beasiswa/kompensasi) dengan alasan (FR-CLS-06).
create or replace function public.rpc_admin_enroll(p_class uuid, p_learner uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya admin'); end if;
  if coalesce(trim(p_reason), '') = '' then perform public.nhw_raise('REASON', 'Alasan wajib diisi'); end if;
  perform public.check_learner_fits_class(p_learner, p_class);
  insert into public.class_members (class_id, user_id, status, enrolled_reason, enrolled_by)
  values (p_class, p_learner, 'active', p_reason, auth.uid()) returning id into v_id;
  perform public.log_audit('MANUAL_ENROLLMENT', 'class_members', v_id::text, p_learner, jsonb_build_object('class', p_class, 'reason', p_reason));
  return v_id;
end $$;

-- Pindah kelas (FR-CLS-05): kapasitas dicek oleh trigger.
create or replace function public.rpc_transfer_member(p_member uuid, p_to_class uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_m public.class_members; v_id uuid;
begin
  if not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya admin'); end if;
  select * into v_m from public.class_members where id = p_member and status = 'active' for update;
  if not found then perform public.nhw_raise('NOT_FOUND', 'Anggota tidak ditemukan'); end if;
  if (select level_id from public.classes where id = p_to_class) <> (select level_id from public.classes where id = v_m.class_id) then
    perform public.nhw_raise('LEVEL_MISMATCH', 'Kelas tujuan harus pada level yang sama');
  end if;
  perform public.check_learner_fits_class(v_m.user_id, p_to_class);
  update public.class_members set status = 'transferred', left_at = now() where id = p_member;
  insert into public.class_members (class_id, user_id, status, order_id, enrolled_reason, enrolled_by)
  values (p_to_class, v_m.user_id, 'active', v_m.order_id, 'Pindah: ' || p_reason, auth.uid()) returning id into v_id;
  perform public.log_audit('CLASS_TRANSFER', 'class_members', v_id::text, v_m.user_id,
                           jsonb_build_object('from', v_m.class_id, 'to', p_to_class, 'reason', p_reason));
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Kredit privat
-- ---------------------------------------------------------------------------
create or replace function public.credit_balance(p_user uuid)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(remaining), 0)::int from (
    select g.id, g.delta + coalesce((select sum(c.delta) from public.credit_ledger c where c.grant_id = g.id), 0) as remaining
      from public.credit_ledger g
     where g.user_id = p_user and g.grant_id is null and (g.expires_at is null or g.expires_at > now())
  ) t where remaining > 0
$$;

-- Ambil grant aktif dengan kedaluwarsa paling awal (FIFO) dan kunci barisnya.
create or replace function public.pick_credit_grant(p_user uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  select g.id into v_id from public.credit_ledger g
   where g.user_id = p_user and g.grant_id is null and (g.expires_at is null or g.expires_at > now())
     and g.delta + coalesce((select sum(c.delta) from public.credit_ledger c where c.grant_id = g.id), 0) > 0
   order by g.expires_at nulls last, g.created_at
   limit 1 for update;
  return v_id;
end $$;

create or replace function public.ledger_write(p_user uuid, p_grant uuid, p_delta int, p_reason text, p_booking uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  insert into public.credit_ledger (user_id, grant_id, delta, reason, booking_id, balance_after, created_by)
  values (p_user, p_grant, p_delta, p_reason, p_booking, public.credit_balance(p_user) + p_delta, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Ketersediaan pengajar
-- ---------------------------------------------------------------------------
create or replace function public.teacher_is_available(p_teacher uuid, p_start timestamptz, p_end timestamptz)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  v_tz text;
  v_local_start timestamp;
  v_local_end timestamp;
  v_max int;
  v_count int;
begin
  select coalesce((select timezone from public.teacher_availability where teacher_id = p_teacher limit 1), 'Asia/Jakarta') into v_tz;
  v_local_start := p_start at time zone v_tz;
  v_local_end   := p_end at time zone v_tz;
  if v_local_start::date <> v_local_end::date and v_local_end::time <> '00:00' then return false; end if;
  if not exists (
    select 1 from public.teacher_availability a
     where a.teacher_id = p_teacher and a.weekday = extract(dow from v_local_start)::int
       and a.start_time <= v_local_start::time and a.end_time >= v_local_end::time
  ) then return false; end if;
  if exists (select 1 from public.teacher_time_off o where o.teacher_id = p_teacher and o.period && tstzrange(p_start, p_end)) then
    return false;
  end if;
  select max_sessions_per_day into v_max from public.teacher_profiles where user_id = p_teacher;
  select count(*) into v_count from public.sessions s
   where s.teacher_id = p_teacher and s.status <> 'cancelled'
     and (s.start_at at time zone v_tz)::date = v_local_start::date;
  return v_count < v_max;
end $$;

-- Slot terbuka pengajar untuk rentang tanggal (untuk UI booking).
create or replace function public.rpc_open_slots(p_teacher uuid, p_from date, p_days int default 14, p_minutes int default 60)
returns table (start_at timestamptz, end_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  a record;
  v_day date;
  v_t timestamp;
begin
  if p_days > 31 then p_days := 31; end if;
  for v_day in select generate_series(p_from, p_from + p_days - 1, interval '1 day')::date loop
    for a in select * from public.teacher_availability where teacher_id = p_teacher and weekday = extract(dow from v_day)::int loop
      v_t := v_day + a.start_time;
      while v_t + make_interval(mins => p_minutes) <= v_day + a.end_time loop
        start_at := v_t at time zone a.timezone;
        end_at := start_at + make_interval(mins => p_minutes);
        if start_at > now() + interval '2 hours'
           and public.teacher_is_available(p_teacher, start_at, end_at)
           and not exists (select 1 from public.sessions s where s.teacher_id = p_teacher and s.status <> 'cancelled'
                            and tstzrange(s.start_at, s.end_at) && tstzrange(start_at, end_at)) then
          return next;
        end if;
        v_t := v_t + make_interval(mins => p_minutes);
      end loop;
    end loop;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Booking privat (FR-BKG-02..05). p_weeks > 1 = jadwal tetap mingguan.
-- ---------------------------------------------------------------------------
create or replace function public.rpc_book_private(
  p_learner uuid, p_teacher uuid, p_level uuid, p_start timestamptz, p_minutes int default 60, p_weeks int default 1
) returns uuid[] language plpgsql security definer set search_path = public as $$
declare
  v_p public.profiles;
  v_segment public.segment;
  v_class uuid;
  v_grant uuid;
  v_session uuid;
  v_booking uuid;
  v_group uuid := case when p_weeks > 1 then gen_random_uuid() end;
  v_start timestamptz;
  v_ids uuid[] := '{}';
  i int;
begin
  if not public.can_act_for(p_learner) then perform public.nhw_raise('FORBIDDEN', 'Tidak berwenang membooking untuk peserta ini'); end if;
  if p_weeks < 1 or p_weeks > 12 then perform public.nhw_raise('BAD_INPUT', 'Jumlah minggu 1–12'); end if;
  if p_minutes not in (30, 45, 60, 75, 90) then perform public.nhw_raise('BAD_INPUT', 'Durasi sesi tidak valid'); end if;
  select * into v_p from public.profiles where id = p_learner;
  v_segment := case when public.age_years(v_p.birth_year_month) < 18 then 'minor' else 'adult' end;
  perform public.check_teacher_assignment(p_teacher, 'private', v_segment, v_p.learning_group);

  if public.credit_balance(p_learner) < p_weeks then
    perform public.nhw_raise('NO_CREDIT', 'Kredit sesi tidak cukup');
  end if;

  -- Kelas privat (satu per pasangan peserta–pengajar–level)
  select c.id into v_class from public.classes c
    join public.class_members m on m.class_id = c.id and m.user_id = p_learner and m.status = 'active'
   where c.format = 'private' and c.teacher_id = p_teacher and c.level_id = p_level and c.status in ('confirmed', 'running')
   limit 1;
  if v_class is null then
    insert into public.classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota, status)
    values ('Privat — ' || v_p.full_name, p_level, 'private', v_segment, v_p.learning_group, p_teacher, 1, 1, 'confirmed')
    returning id into v_class;
    insert into public.class_members (class_id, user_id, status, enrolled_by) values (v_class, p_learner, 'active', auth.uid());
  end if;

  for i in 0 .. p_weeks - 1 loop
    v_start := p_start + make_interval(days => 7 * i);
    if v_start < now() + interval '2 hours' then perform public.nhw_raise('TOO_SOON', 'Booking minimal 2 jam sebelum sesi'); end if;
    if not public.teacher_is_available(p_teacher, v_start, v_start + make_interval(mins => p_minutes)) then
      perform public.nhw_raise('SLOT_UNAVAILABLE', 'Slot ' || to_char(v_start at time zone v_p.timezone, 'DD Mon HH24:MI') || ' tidak tersedia');
    end if;
    begin
      insert into public.sessions (class_id, teacher_id, start_at, end_at)
      values (v_class, p_teacher, v_start, v_start + make_interval(mins => p_minutes)) returning id into v_session;
    exception when exclusion_violation then
      perform public.nhw_raise('TEACHER_OVERLAP', 'Slot sudah terisi');
    end;
    v_grant := public.pick_credit_grant(p_learner);
    insert into public.bookings (learner_id, teacher_id, class_id, session_id, recurring_group, booked_by)
    values (p_learner, p_teacher, v_class, v_session, v_group, auth.uid()) returning id into v_booking;
    update public.bookings set credit_ledger_id = public.ledger_write(p_learner, v_grant, -1, 'booking', v_booking) where id = v_booking;
    insert into public.learning_events (user_id, event, class_id, ref_id) values (p_learner, 'SESSION_SCHEDULED', v_class, v_session);
    insert into public.notifications (user_id, channel, template, payload, dedupe_key)
    values (p_teacher, 'email', 'booking_new', jsonb_build_object('session_id', v_session), 'booking_new:' || v_booking);
    v_ids := v_ids || v_booking;
  end loop;
  return v_ids;
end $$;

-- Pembatalan/reschedule sesuai kebijakan §5.4 (FR-BKG-04). Mutasi kredit tercatat di ledger.
create or replace function public.rpc_cancel_booking(p_booking uuid, p_reason text default null, p_admin_outcome public.booking_status default null, p_refund boolean default null)
returns public.booking_status language plpgsql security definer set search_path = public as $$
declare
  v_b public.bookings;
  v_s public.sessions;
  v_status public.booking_status;
  v_refund boolean;
  v_grant uuid;
begin
  select * into v_b from public.bookings where id = p_booking for update;
  if not found or v_b.status <> 'booked' then perform public.nhw_raise('NOT_FOUND', 'Booking tidak dapat dibatalkan'); end if;
  select * into v_s from public.sessions where id = v_b.session_id for update;

  if p_admin_outcome is not null then
    if not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya admin'); end if;
    if coalesce(trim(p_reason), '') = '' then perform public.nhw_raise('REASON', 'Alasan wajib diisi'); end if;
    v_status := p_admin_outcome;
    v_refund := coalesce(p_refund, p_admin_outcome in ('cancelled_by_teacher', 'no_show_teacher', 'tech_issue', 'cancelled_by_learner'));
  elsif auth.uid() = v_b.teacher_id then
    v_status := 'cancelled_by_teacher'; v_refund := true;
  elsif public.can_act_for(v_b.learner_id) then
    if v_s.start_at - now() >= make_interval(hours => (public.setting('private.cancel_free_hours'))::int) then
      v_status := 'cancelled_by_learner'; v_refund := true;
    else
      v_status := 'cancelled_late'; v_refund := false;
    end if;
  else
    perform public.nhw_raise('FORBIDDEN', 'Tidak berwenang');
  end if;

  update public.bookings set status = v_status, cancelled_by = auth.uid(), cancel_reason = p_reason, cancelled_at = now()
   where id = p_booking;
  -- Sesi dibebaskan dari jadwal pengajar kecuali kejadian setelah sesi (no-show)
  if v_status not in ('no_show_learner', 'no_show_teacher') then
    update public.sessions set status = 'cancelled', cancel_reason = v_status::text where id = v_s.id;
  end if;
  if v_refund then
    select grant_id into v_grant from public.credit_ledger where id = v_b.credit_ledger_id;
    perform public.ledger_write(v_b.learner_id, v_grant, 1,
      case when v_status in ('cancelled_by_teacher', 'no_show_teacher') then 'teacher_cancel_refund' else 'cancel_refund' end, p_booking);
  end if;
  perform public.log_audit('BOOKING_CANCELLED', 'bookings', p_booking::text, v_b.learner_id,
                           jsonb_build_object('status', v_status, 'refund', v_refund, 'reason', p_reason));
  return v_status;
end $$;

-- ---------------------------------------------------------------------------
-- Presensi & penyelesaian sesi (FR-LIVE-05, FR-LIVE-07)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_mark_attendance(p_session uuid, p_user uuid, p_status public.attendance_status)
returns void language plpgsql security definer set search_path = public as $$
declare v_s public.sessions;
begin
  select * into v_s from public.sessions where id = p_session;
  if not found then perform public.nhw_raise('NOT_FOUND', 'Sesi tidak ditemukan'); end if;
  if v_s.teacher_id <> auth.uid() and not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya pengajar sesi'); end if;
  if v_s.status = 'cancelled' then perform public.nhw_raise('CANCELLED', 'Sesi dibatalkan'); end if;
  if v_s.start_at > now() + interval '30 minutes' then perform public.nhw_raise('TOO_EARLY', 'Presensi dapat diisi saat sesi berlangsung'); end if;
  if not exists (select 1 from public.class_members where class_id = v_s.class_id and user_id = p_user and status in ('active', 'completed')) then
    perform public.nhw_raise('NOT_MEMBER', 'Peserta bukan anggota kelas');
  end if;
  insert into public.attendance (session_id, user_id, status, marked_by) values (p_session, p_user, p_status, auth.uid())
  on conflict (session_id, user_id) do update set status = excluded.status, marked_by = excluded.marked_by, marked_at = now();
  insert into public.learning_events (user_id, event, class_id, ref_id) values (p_user, 'SESSION_ATTENDANCE_MARKED', v_s.class_id, p_session);
end $$;

create or replace function public.rpc_complete_session(p_session uuid, p_notes text, p_assignment_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_s public.sessions; v_att public.attendance_status;
begin
  select * into v_s from public.sessions where id = p_session for update;
  if v_s.teacher_id <> auth.uid() and not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya pengajar sesi'); end if;
  if v_s.status <> 'scheduled' then perform public.nhw_raise('STATE', 'Sesi tidak dalam status terjadwal'); end if;
  if v_s.start_at > now() then perform public.nhw_raise('TOO_EARLY', 'Sesi belum dimulai'); end if;
  -- Semua anggota aktif harus sudah ditandai presensinya
  if exists (select 1 from public.class_members m where m.class_id = v_s.class_id and m.status = 'active'
              and not exists (select 1 from public.attendance a where a.session_id = p_session and a.user_id = m.user_id)) then
    perform public.nhw_raise('ATTENDANCE_INCOMPLETE', 'Lengkapi presensi semua peserta terlebih dahulu');
  end if;
  update public.sessions set status = 'completed', completed_at = now(), notes = p_notes, assignment_note = p_assignment_note where id = p_session;
  -- Privat: booking selesai / no-show peserta (kredit tetap terpakai)
  select a.status into v_att from public.bookings b join public.attendance a on a.session_id = b.session_id and a.user_id = b.learner_id
   where b.session_id = p_session;
  update public.bookings set status = case when v_att = 'absent' then 'no_show_learner'::public.booking_status else 'completed'::public.booking_status end
   where session_id = p_session and status = 'booked';
  insert into public.learning_events (user_id, event, class_id, ref_id)
  select m.user_id, 'SESSION_COMPLETED', v_s.class_id, p_session from public.class_members m
   where m.class_id = v_s.class_id and m.status = 'active';
end $$;

-- ---------------------------------------------------------------------------
-- Link sesi live (FR-LIVE-03/04): hanya untuk peserta terdaftar & staf berwenang,
-- aktif n menit sebelum sesi, setiap akses tercatat.
-- ---------------------------------------------------------------------------
create or replace function public.rpc_get_join_url(p_session uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_s public.sessions;
  v_url text;
  v_staff boolean;
begin
  select * into v_s from public.sessions where id = p_session;
  if not found or v_s.status = 'cancelled' then perform public.nhw_raise('NOT_FOUND', 'Sesi tidak tersedia'); end if;
  v_staff := v_s.teacher_id = auth.uid() or public.is_ops() or public.supervises_class(v_s.class_id);
  if not v_staff then
    if not public.is_class_member(v_s.class_id) or not public.account_active() then
      perform public.nhw_raise('FORBIDDEN', 'Anda tidak terdaftar di sesi ini');
    end if;
    if now() < v_s.start_at - make_interval(mins => (public.setting('live.join_window_minutes'))::int) then
      perform public.nhw_raise('TOO_EARLY', 'Tombol Masuk Kelas aktif 15 menit sebelum sesi');
    end if;
    if now() > v_s.end_at then perform public.nhw_raise('ENDED', 'Sesi telah berakhir'); end if;
  end if;
  select coalesce(case when v_staff and v_s.teacher_id = auth.uid() then host_url end, join_url) into v_url
    from public.session_meeting_links where session_id = p_session;
  if v_url is null then perform public.nhw_raise('NO_LINK', 'Link sesi belum tersedia. Hubungi admin'); end if;
  perform public.log_audit('LIVE_LINK_ACCESSED', 'sessions', p_session::text, auth.uid(), '{}'::jsonb);
  return v_url;
end $$;

create or replace function public.rpc_set_meeting_link(p_session uuid, p_join_url text, p_host_url text default null, p_passcode text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_s public.sessions;
begin
  select * into v_s from public.sessions where id = p_session;
  if v_s.teacher_id <> auth.uid() and not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Tidak berwenang'); end if;
  if p_join_url !~ '^https://' then perform public.nhw_raise('BAD_INPUT', 'Link harus https'); end if;
  insert into public.session_meeting_links (session_id, join_url, host_url, passcode, updated_by)
  values (p_session, p_join_url, p_host_url, p_passcode, auth.uid())
  on conflict (session_id) do update set join_url = excluded.join_url, host_url = excluded.host_url,
     passcode = excluded.passcode, updated_by = excluded.updated_by, updated_at = now();
  perform public.log_audit('LIVE_LINK_SET', 'sessions', p_session::text, null, '{}'::jsonb);
end $$;
