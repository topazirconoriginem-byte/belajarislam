-- =============================================================================
-- 0019 Kurikulum standar per segmen, nilai per sesi, setoran opsional, privat dinamis
--  * levels.track: 'standard' (kelas standar program, mis. Tahsin Anak) atau 'special' (kelas khusus berjenjang).
--  * Penilaian per sesi: presensi + nilai 1–5 + catatan pengajar (pengganti setoran audio).
--  * Setoran audio dapat dimatikan (feature.recitation) — ditegakkan di RPC; ujian level tetap.
--  * Privat dinamis: paket privat (maks peserta, durasi, segmen), privat keluarga, kelas instansi
--    dengan kode gabung.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Kurikulum standar vs kelas khusus
-- ---------------------------------------------------------------------------
alter table public.levels add column if not exists track text not null default 'special';
alter table public.levels add constraint levels_track check (track in ('standard', 'special'));
alter table public.levels add column if not exists segment public.segment;   -- null = semua segmen

create or replace function public.classes_level_segment()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_seg public.segment;
begin
  select segment into v_seg from public.levels where id = new.level_id;
  if v_seg is not null and new.format = 'group' and v_seg <> new.segment then
    perform public.nhw_raise('SEGMENT_MISMATCH', 'Kurikulum ini untuk segmen ' || public.segment_label(v_seg));
  end if;
  return new;
end $$;
create trigger classes_level_segment before insert or update of level_id, segment on public.classes
  for each row execute function public.classes_level_segment();

-- ---------------------------------------------------------------------------
-- Penilaian per sesi
-- ---------------------------------------------------------------------------
alter table public.attendance add column if not exists score smallint;
alter table public.attendance add constraint attendance_score check (score is null or score between 1 and 5);
alter table public.attendance add column if not exists teacher_note text;
alter table public.attendance add constraint attendance_note_len check (teacher_note is null or char_length(teacher_note) <= 1000);

-- p_rows: [{"user_id": "...", "status": "present|late|absent|excused", "score": 1..5|null, "note": "..."}]
create or replace function public.rpc_save_session_assessment(p_session uuid, p_rows jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_s public.sessions;
  r jsonb;
  v_user uuid;
  v_score int;
  n int := 0;
begin
  select * into v_s from public.sessions where id = p_session;
  if not found then perform public.nhw_raise('NOT_FOUND', 'Sesi tidak ditemukan'); end if;
  if v_s.teacher_id <> auth.uid() and not public.is_class_teacher(v_s.class_id) and not public.supervises_class(v_s.class_id)
     and not public.is_ops() then
    perform public.nhw_raise('FORBIDDEN', 'Hanya pengajar sesi');
  end if;
  if v_s.status = 'cancelled' then perform public.nhw_raise('CANCELLED', 'Sesi dibatalkan'); end if;
  if v_s.start_at > now() + interval '30 minutes' then perform public.nhw_raise('TOO_EARLY', 'Penilaian dapat diisi saat sesi berlangsung'); end if;
  if jsonb_typeof(p_rows) <> 'array' then perform public.nhw_raise('BAD_INPUT', 'Format penilaian tidak valid'); end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    v_user := (r->>'user_id')::uuid;
    if not exists (select 1 from public.class_members where class_id = v_s.class_id and user_id = v_user and status in ('active', 'completed')) then
      perform public.nhw_raise('NOT_MEMBER', 'Peserta bukan anggota kelas');
    end if;
    v_score := nullif(r->>'score', '')::int;
    if v_score is not null and (v_score < 1 or v_score > 5) then perform public.nhw_raise('BAD_INPUT', 'Nilai 1–5'); end if;
    insert into public.attendance (session_id, user_id, status, marked_by, score, teacher_note)
    values (p_session, v_user, (r->>'status')::public.attendance_status, auth.uid(), v_score, nullif(trim(r->>'note'), ''))
    on conflict (session_id, user_id) do update set status = excluded.status, marked_by = excluded.marked_by, marked_at = now(),
      score = excluded.score, teacher_note = excluded.teacher_note;
    insert into public.learning_events (user_id, event, class_id, ref_id) values (v_user, 'SESSION_ATTENDANCE_MARKED', v_s.class_id, p_session);
    n := n + 1;
  end loop;
  perform public.log_audit('SESSION_ASSESSED', 'sessions', p_session::text, null, jsonb_build_object('rows', n));
  return n;
end $$;

-- Progres: bila belum ada skor rubrik, Penguasaan = rata-rata nilai sesi / 5.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.fn_class_progress(uuid,uuid)'::regprocedure);
  if position('v_savg' in d) = 0 then
    d := replace(d, 'v_comp jsonb; v_req int; v_met int; mastery numeric;',
                    'v_comp jsonb; v_req int; v_met int; mastery numeric; v_savg numeric; v_scnt int; v_src text := ''rubric'';');
    d := replace(d, 'mastery := case when coalesce(v_req, 0) = 0 then null else round(100.0 * v_met / v_req, 1) end;',
'mastery := case when coalesce(v_req, 0) = 0 then null else round(100.0 * v_met / v_req, 1) end;
  select avg(a.score), count(a.score) into v_savg, v_scnt
    from public.attendance a join public.sessions s on s.id = a.session_id
   where s.class_id = p_class and a.user_id = p_learner and a.score is not null;
  if v_scnt > 0 and not exists (select 1 from public.rubric_scores rs where rs.learner_id = p_learner and rs.level_id = v_c.level_id
                                   and not rs.is_calibration) then
    mastery := round(100.0 * v_savg / 5, 1);
    v_src := ''session'';
  end if;');
    d := replace(d, '''mastery'', jsonb_build_object(''pct'', mastery,',
                    '''mastery'', jsonb_build_object(''pct'', mastery, ''source'', v_src, ''session_avg'', round(v_savg, 2), ''session_scored'', coalesce(v_scnt, 0),');
    if position('v_src := ''session''' in d) = 0 or position('''session_avg''' in d) = 0 then
      raise exception 'patch fn_class_progress gagal';
    end if;
    execute d;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Setoran audio opsional (feature.recitation). Ujian level tidak terpengaruh.
-- ---------------------------------------------------------------------------
create or replace function public.feature_on(p_key text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((public.setting(p_key))::boolean, true)
$$;

do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.rpc_create_assignment(uuid,text,text,timestamptz,uuid,int,boolean)'::regprocedure);
  n := replace(d, '  insert into public.assignments (class_id, session_id, title, instructions, due_at, max_seconds, is_required, created_by)',
'  if not public.feature_on(''feature.recitation'') then
    perform public.nhw_raise(''FEATURE_OFF'', ''Fitur tugas setoran rekaman sedang dinonaktifkan'');
  end if;
  insert into public.assignments (class_id, session_id, title, instructions, due_at, max_seconds, is_required, created_by)');
  if n = d then raise exception 'patch rpc_create_assignment gagal'; end if;
  execute n;

  d := pg_get_functiondef('public.rpc_create_submission(uuid,uuid)'::regprocedure);
  n := replace(d, 'if not public.is_class_member(p_class) then perform public.nhw_raise(''FORBIDDEN'', ''Anda bukan peserta kelas ini''); end if;',
'if not public.is_class_member(p_class) then perform public.nhw_raise(''FORBIDDEN'', ''Anda bukan peserta kelas ini''); end if;
  if not public.feature_on(''feature.recitation'')
     and (p_assignment is null or not exists (select 1 from public.assignments x where x.id = p_assignment and x.is_exam)) then
    perform public.nhw_raise(''FEATURE_OFF'', ''Fitur setoran rekaman sedang dinonaktifkan'');
  end if;');
  if n = d then raise exception 'patch rpc_create_submission gagal'; end if;
  execute n;
end $$;

-- ---------------------------------------------------------------------------
-- Privat dinamis: paket, kapasitas, kelas keluarga/instansi
-- ---------------------------------------------------------------------------
alter table public.products add column if not exists program_id uuid references public.programs (id);
alter table public.products add column if not exists segment public.segment;
alter table public.products add column if not exists max_participants int not null default 1;
alter table public.products add constraint products_max_participants check (max_participants between 1 and 100);
alter table public.products add column if not exists session_minutes int;
alter table public.products add constraint products_session_minutes check (session_minutes is null or session_minutes between 15 and 240);
alter table public.products add column if not exists audience text not null default 'individual';
alter table public.products add constraint products_audience check (audience in ('individual', 'family', 'corporate'));

alter table public.classes drop constraint capacity_rules;
alter table public.classes add constraint capacity_rules check (
  (format = 'group'   and capacity between 1 and 10  and min_quota between 1 and capacity) or
  (format = 'private' and capacity between 1 and 100 and min_quota between 1 and capacity)
);
alter table public.classes add column if not exists owner_user_id uuid references public.profiles (id);
alter table public.classes add column if not exists client_name text;
alter table public.classes add column if not exists contract_note text;
alter table public.classes add column if not exists join_code text;
alter table public.classes add column if not exists private_product_id uuid references public.products (id);
create unique index if not exists classes_join_code_key on public.classes (upper(join_code)) where join_code is not null;

create or replace function public.new_join_code()
returns text language sql volatile set search_path = public as $$
  select upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
$$;

create or replace function public.validate_class_row()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.teacher_id <> old.teacher_id or new.segment <> old.segment
     or new.learning_group is distinct from old.learning_group then
    perform public.check_teacher_assignment(new.teacher_id, new.format, new.segment, new.learning_group);
  end if;
  if new.format = 'group' and new.capacity > (public.setting('group_class.max_capacity'))::int then
    perform public.nhw_raise('CAPACITY', 'Kapasitas melebihi batas kebijakan');
  end if;
  if new.format = 'private' and new.capacity > coalesce((public.setting('private.max_participants'))::int, 30) then
    perform public.nhw_raise('CAPACITY', 'Peserta privat melebihi batas kebijakan');
  end if;
  return new;
end $$;

-- Mesin N sesi & salinan rencana sesi juga untuk kelas privat berjadwal tetap (instansi)
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.fn_generate_sessions(uuid)'::regprocedure);
  n := replace(d, 'if v_c.format <> ''group'' or v_c.starts_on is null then return 0; end if;',
                  'if (v_c.format <> ''group'' and v_c.session_count is null) or v_c.starts_on is null then return 0; end if;');
  if n = d then raise exception 'patch fn_generate_sessions gagal'; end if;
  execute n;
end $$;

create or replace function public.classes_copy_plans()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.format = 'group' or new.session_count is not null then perform public.fn_copy_level_session_plans(new.id); end if;
  return null;
end $$;

-- Sisa kredit per paket (grant asal produk)
create or replace function public.credit_balance_product(p_user uuid, p_product uuid)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(remaining), 0)::int from (
    select g.delta + coalesce((select sum(c.delta) from public.credit_ledger c where c.grant_id = g.id), 0) as remaining
      from public.credit_ledger g
     where g.user_id = p_user and g.grant_id is null and g.product_id = p_product
       and (g.expires_at is null or g.expires_at > now())) t where remaining > 0
$$;

create or replace function public.pick_credit_grant_product(p_user uuid, p_product uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  select g.id into v_id from public.credit_ledger g
   where g.user_id = p_user and g.grant_id is null and g.product_id = p_product and (g.expires_at is null or g.expires_at > now())
     and g.delta + coalesce((select sum(c.delta) from public.credit_ledger c where c.grant_id = g.id), 0) > 0
   order by g.expires_at nulls last, g.created_at
   limit 1 for update;
  return v_id;
end $$;

-- Paket privat yang dimiliki peserta (untuk wizard booking)
create or replace function public.rpc_my_private_packages(p_learner uuid default null)
returns table (product_id uuid, name text, audience text, max_participants int, session_minutes int,
               segment public.segment, level_id uuid, remaining int, expires_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_l uuid := coalesce(p_learner, auth.uid());
begin
  if not (v_l = auth.uid() or public.is_guardian_of(v_l) or public.is_ops()) then
    perform public.nhw_raise('FORBIDDEN', 'Tidak berwenang');
  end if;
  return query
  select p.id, p.name, p.audience, p.max_participants, p.session_minutes, p.segment, p.level_id,
         public.credit_balance_product(v_l, p.id),
         (select min(g.expires_at) from public.credit_ledger g where g.user_id = v_l and g.grant_id is null and g.product_id = p.id
             and (g.expires_at is null or g.expires_at > now()))
    from public.products p
   where p.kind = 'private_credits'
     and exists (select 1 from public.credit_ledger g where g.user_id = v_l and g.grant_id is null and g.product_id = p.id)
     and public.credit_balance_product(v_l, p.id) > 0
   order by p.name;
end $$;

-- Booking privat (menggantikan 0008/0013): paket opsional & peserta tambahan (keluarga/grup kecil).
drop function if exists public.rpc_book_private(uuid, uuid, uuid, timestamptz, int, int);
create or replace function public.rpc_book_private(
  p_learner uuid, p_teacher uuid, p_level uuid, p_start timestamptz, p_minutes int default 60, p_weeks int default 1,
  p_product uuid default null, p_participants uuid[] default null
) returns uuid[] language plpgsql security definer set search_path = public as $$
declare
  v_p public.profiles;
  v_pr public.products;
  v_cap int := 1;
  v_people uuid[];
  v_x uuid;
  v_segment public.segment;
  v_group public.learning_group;
  v_groups int;
  v_class uuid;
  v_grant uuid;
  v_session uuid;
  v_booking uuid;
  v_group_id uuid := case when p_weeks > 1 then gen_random_uuid() end;
  v_start timestamptz;
  v_ids uuid[] := '{}';
  i int;
begin
  if not public.can_act_for(p_learner) then perform public.nhw_raise('FORBIDDEN', 'Tidak berwenang membooking untuk peserta ini'); end if;
  if p_weeks < 1 or p_weeks > 12 then perform public.nhw_raise('BAD_INPUT', 'Jumlah minggu 1–12'); end if;

  if p_product is not null then
    select * into v_pr from public.products where id = p_product and kind = 'private_credits';
    if not found then perform public.nhw_raise('NOT_FOUND', 'Paket privat tidak ditemukan'); end if;
    v_cap := v_pr.max_participants;
    if v_pr.session_minutes is not null then p_minutes := v_pr.session_minutes; end if;
  end if;
  if (v_pr.id is null or v_pr.session_minutes is null)
     and not (public.setting('private.session_minutes') @> to_jsonb(p_minutes)) then
    perform public.nhw_raise('BAD_INPUT', 'Durasi sesi tidak valid');
  end if;

  -- Peserta: pemilik kredit + peserta tambahan yang diwakili (diri sendiri / anak / remaja)
  v_people := array[p_learner];
  foreach v_x in array coalesce(p_participants, '{}'::uuid[]) loop
    if v_x = any(v_people) then continue; end if;
    if not (public.can_act_for(v_x) or v_x = auth.uid()) then
      perform public.nhw_raise('FORBIDDEN', 'Peserta tambahan harus diri Anda atau anak/remaja yang Anda wakili');
    end if;
    v_people := v_people || v_x;
  end loop;
  if cardinality(v_people) > v_cap then
    perform public.nhw_raise('CLASS_FULL', 'Paket ini untuk maksimal ' || v_cap || ' peserta');
  end if;
  if v_pr.segment is not null and exists (select 1 from unnest(v_people) u where public.learner_segment(u) <> v_pr.segment) then
    perform public.nhw_raise('SEGMENT_MISMATCH', 'Paket ini untuk segmen ' || public.segment_label(v_pr.segment));
  end if;

  select * into v_p from public.profiles where id = p_learner;
  -- Segmen paling protektif; kelompok belajar campuran bila berbeda
  select case when bool_or(public.learner_segment(u) = 'child') then 'child'::public.segment
              when bool_or(public.learner_segment(u) = 'minor') then 'minor'::public.segment
              else 'adult'::public.segment end,
         count(distinct p.learning_group), min(p.learning_group::text)::public.learning_group
    into v_segment, v_groups, v_group
    from unnest(v_people) u join public.profiles p on p.id = u;
  if v_groups > 1 then v_group := null; end if;
  perform public.check_teacher_assignment(p_teacher, 'private', v_segment, v_group);

  if (case when p_product is null then public.credit_balance(p_learner) else public.credit_balance_product(p_learner, p_product) end) < p_weeks then
    perform public.nhw_raise('NO_CREDIT', 'Kredit sesi tidak cukup');
  end if;

  -- Kelas privat: satu per pemilik–pengajar–level–paket
  select c.id into v_class from public.classes c
   where c.format = 'private' and c.teacher_id = p_teacher and c.level_id = p_level and c.status in ('confirmed', 'running')
     and c.client_name is null and c.private_product_id is not distinct from p_product
     and (c.owner_user_id = p_learner
          or (c.owner_user_id is null and exists (select 1 from public.class_members m where m.class_id = c.id and m.user_id = p_learner and m.status = 'active')))
   limit 1;
  if v_class is null then
    insert into public.classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota, status,
                                owner_user_id, private_product_id, join_code)
    values (case when v_cap > 1 then 'Privat ' || coalesce(v_pr.name, 'grup') || ' — ' || v_p.full_name else 'Privat — ' || v_p.full_name end,
            p_level, 'private', v_segment, v_group, p_teacher, v_cap, 1, 'confirmed',
            p_learner, p_product, case when v_cap > 1 then public.new_join_code() end)
    returning id into v_class;
  end if;
  foreach v_x in array v_people loop
    if not exists (select 1 from public.class_members m where m.class_id = v_class and m.user_id = v_x and m.status = 'active') then
      insert into public.class_members (class_id, user_id, status, enrolled_by) values (v_class, v_x, 'active', auth.uid());
    end if;
  end loop;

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
    v_grant := case when p_product is null then public.pick_credit_grant(p_learner) else public.pick_credit_grant_product(p_learner, p_product) end;
    insert into public.bookings (learner_id, teacher_id, class_id, session_id, recurring_group, booked_by)
    values (p_learner, p_teacher, v_class, v_session, v_group_id, auth.uid()) returning id into v_booking;
    update public.bookings set credit_ledger_id = public.ledger_write(p_learner, v_grant, -1, 'booking', v_booking) where id = v_booking;
    insert into public.learning_events (user_id, event, class_id, ref_id)
    select u, 'SESSION_SCHEDULED', v_class, v_session from unnest(v_people) u;
    insert into public.notifications (user_id, channel, template, payload, dedupe_key)
    values (p_teacher, 'email', 'booking_new', jsonb_build_object('session_id', v_session), 'booking_new:' || v_booking);
    v_ids := v_ids || v_booking;
  end loop;
  return v_ids;
end $$;

-- Kelas instansi/perusahaan: privat berjadwal tetap, kode gabung, tagihan manual.
create or replace function public.rpc_admin_create_private_class(
  p_title text, p_level uuid, p_teacher uuid, p_client text, p_capacity int, p_segment public.segment,
  p_group public.learning_group, p_schedule jsonb, p_starts date, p_count int, p_contract_note text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; n int;
begin
  if not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya admin'); end if;
  if coalesce(trim(p_client), '') = '' then perform public.nhw_raise('BAD_INPUT', 'Nama instansi wajib diisi'); end if;
  if jsonb_typeof(p_schedule) <> 'array' or jsonb_array_length(p_schedule) = 0 then
    perform public.nhw_raise('BAD_INPUT', 'Isi minimal satu jadwal mingguan');
  end if;
  if p_starts is null or p_count is null then perform public.nhw_raise('BAD_INPUT', 'Tanggal mulai & jumlah sesi wajib diisi'); end if;
  insert into public.classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota, status,
                              schedule, starts_on, session_count, client_name, contract_note, join_code, created_by)
  values (p_title, p_level, 'private', p_segment, p_group, p_teacher, p_capacity, 1, 'draft',
          p_schedule, p_starts, p_count, trim(p_client), nullif(trim(p_contract_note), ''), public.new_join_code(), auth.uid())
  returning id into v_id;
  update public.classes set status = 'open' where id = v_id;
  n := public.fn_generate_sessions(v_id);
  update public.classes set status = 'confirmed' where id = v_id;
  perform public.log_audit('PRIVATE_CLASS_CREATED', 'classes', v_id::text, null,
                           jsonb_build_object('client', p_client, 'capacity', p_capacity, 'sessions', n));
  return v_id;
end $$;

-- Info kelas dari kode (sebelum bergabung)
create or replace function public.rpc_private_class_by_code(p_code text)
returns table (class_id uuid, title text, client_name text, teacher_name text, segment public.segment,
               learning_group public.learning_group, schedule jsonb, schedule_timezone text, starts_on date, ends_on date,
               session_count int, seats_left int, already boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.title, c.client_name, tp.display_name, c.segment, c.learning_group, c.schedule, c.schedule_timezone,
         c.starts_on, c.ends_on, c.session_count,
         c.capacity - (select count(*)::int from public.class_members m where m.class_id = c.id and m.status = 'active'),
         exists (select 1 from public.class_members m where m.class_id = c.id and m.user_id = auth.uid() and m.status = 'active')
    from public.classes c
    left join public.teacher_profiles tp on tp.user_id = c.teacher_id
   where auth.uid() is not null and c.join_code is not null and upper(c.join_code) = upper(trim(p_code))
     and c.format = 'private' and c.status in ('open', 'confirmed', 'running')
$$;

create or replace function public.rpc_join_private_by_code(p_code text, p_learner uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_c public.classes;
  v_l uuid := coalesce(p_learner, auth.uid());
begin
  if not public.can_act_for(v_l) then perform public.nhw_raise('FORBIDDEN', 'Akun belum aktif atau tidak berwenang'); end if;
  select * into v_c from public.classes
   where join_code is not null and upper(join_code) = upper(trim(p_code)) and format = 'private'
     and status in ('open', 'confirmed', 'running')
   for update;
  if not found then perform public.nhw_raise('NOT_FOUND', 'Kode kelas tidak valid'); end if;
  if exists (select 1 from public.class_members where class_id = v_c.id and user_id = v_l and status = 'active') then
    perform public.nhw_raise('ALREADY', 'Sudah terdaftar di kelas ini');
  end if;
  if v_c.client_name is not null then
    perform public.check_learner_fits_class(v_l, v_c.id);
  end if;
  insert into public.class_members (class_id, user_id, status, enrolled_by, enrolled_reason)
  values (v_c.id, v_l, 'active', auth.uid(), 'kode gabung');
  perform public.log_audit('CLASS_JOINED_BY_CODE', 'classes', v_c.id::text, v_l, '{}'::jsonb);
  return v_c.id;
end $$;

create or replace function public.rpc_regenerate_join_code(p_class uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_code text := public.new_join_code();
begin
  if not (public.is_ops() or exists (select 1 from public.classes where id = p_class and owner_user_id = auth.uid())) then
    perform public.nhw_raise('FORBIDDEN', 'Tidak berwenang');
  end if;
  update public.classes set join_code = v_code where id = p_class and format = 'private';
  if not found then perform public.nhw_raise('NOT_FOUND', 'Kelas privat tidak ditemukan'); end if;
  perform public.log_audit('JOIN_CODE_REGENERATED', 'classes', p_class::text, null, '{}'::jsonb);
  return v_code;
end $$;

-- ---------------------------------------------------------------------------
-- Hak eksekusi
-- ---------------------------------------------------------------------------
revoke execute on function public.classes_level_segment(), public.new_join_code(),
  public.credit_balance_product(uuid, uuid), public.pick_credit_grant_product(uuid, uuid)
  from public, anon, authenticated;
revoke execute on function public.feature_on(text) from public, anon;
grant execute on function public.feature_on(text) to authenticated;
revoke execute on function public.rpc_save_session_assessment(uuid, jsonb), public.rpc_my_private_packages(uuid),
  public.rpc_book_private(uuid, uuid, uuid, timestamptz, int, int, uuid, uuid[]),
  public.rpc_admin_create_private_class(text, uuid, uuid, text, int, public.segment, public.learning_group, jsonb, date, int, text),
  public.rpc_private_class_by_code(text), public.rpc_join_private_by_code(text, uuid), public.rpc_regenerate_join_code(uuid)
  from public, anon;
grant execute on function public.rpc_save_session_assessment(uuid, jsonb), public.rpc_my_private_packages(uuid),
  public.rpc_book_private(uuid, uuid, uuid, timestamptz, int, int, uuid, uuid[]),
  public.rpc_admin_create_private_class(text, uuid, uuid, text, int, public.segment, public.learning_group, jsonb, date, int, text),
  public.rpc_private_class_by_code(text), public.rpc_join_private_by_code(text, uuid), public.rpc_regenerate_join_code(uuid)
  to authenticated;
