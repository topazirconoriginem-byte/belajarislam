-- =============================================================================
-- 0016 Kelas berbasis N sesi + materi per sesi
--  * Level punya jumlah sesi baku (mis. 8) dan "rencana sesi" (template materi per sesi).
--  * Kelas kelompok: hari/jam + tanggal mulai + jumlah sesi → tanggal selesai dihitung,
--    sesi dibuat tepat N (melewati libur), rencana sesi disalin ke kelas & bisa diubah per kelas.
--  * Murid melihat semua sesi sejak awal; isi materi terbuka H-n (kebijakan) — ditegakkan di DB.
--  * Rekap pendaftaran per periode untuk admin.
--  * Teman sekelas baru terlihat setelah kelas dikonfirmasi (kebijakan).
-- =============================================================================

insert into public.policy_settings (key, value, description) values
  ('class.session_material_unlock_hours', '24', 'Materi sesi terbuka bagi peserta n jam sebelum sesi dimulai'),
  ('class.classmates_visible_statuses', '["confirmed", "running", "completed"]', 'Status kelas saat peserta boleh melihat teman sekelas')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Skema
-- ---------------------------------------------------------------------------
alter table public.levels  add column if not exists session_count int not null default 8;
alter table public.levels  add constraint levels_session_count check (session_count between 1 and 60);
alter table public.classes add column if not exists session_count int;  -- null = perilaku lama (rentang tanggal) / privat
alter table public.classes add constraint classes_session_count check (session_count is null or session_count between 1 and 60);
alter table public.sessions add column if not exists seq int;

-- Backfill nomor sesi untuk sesi yang sudah ada
update public.sessions s set seq = x.rn
  from (select id, row_number() over (partition by class_id order by start_at, created_at) as rn from public.sessions) x
 where x.id = s.id and s.seq is null;
create unique index if not exists sessions_class_seq_live on public.sessions (class_id, seq) where status <> 'cancelled';

create table public.level_session_plans (
  id          uuid primary key default gen_random_uuid(),
  level_id    uuid not null references public.levels (id) on delete cascade,
  seq         int not null check (seq between 1 and 60),
  title       text not null,
  summary     text,
  objectives  text,
  body_md     text,
  updated_by  uuid references public.profiles (id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (level_id, seq)
);
create table public.level_session_plan_lessons (
  plan_id    uuid not null references public.level_session_plans (id) on delete cascade,
  lesson_id  uuid not null references public.lessons (id) on delete cascade,
  sort_order int not null default 0,
  primary key (plan_id, lesson_id)
);
create table public.class_session_plans (
  id             uuid primary key default gen_random_uuid(),
  class_id       uuid not null references public.classes (id) on delete cascade,
  seq            int not null check (seq between 1 and 60),
  title          text not null,
  summary        text,
  objectives     text,
  body_md        text,
  source_plan_id uuid references public.level_session_plans (id) on delete set null,
  updated_by     uuid references public.profiles (id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (class_id, seq)
);
create table public.class_session_plan_lessons (
  plan_id    uuid not null references public.class_session_plans (id) on delete cascade,
  lesson_id  uuid not null references public.lessons (id) on delete cascade,
  sort_order int not null default 0,
  primary key (plan_id, lesson_id)
);
create index on public.level_session_plan_lessons (lesson_id);
create index on public.class_session_plan_lessons (lesson_id);
create trigger level_session_plans_touch before update on public.level_session_plans for each row execute function public.touch_updated_at();
create trigger class_session_plans_touch before update on public.class_session_plans for each row execute function public.touch_updated_at();

-- Baca langsung hanya staf/pengajar kelas; peserta membaca lewat rpc_class_session_outline (penguncian di DB).
alter table public.level_session_plans enable row level security;
alter table public.level_session_plan_lessons enable row level security;
alter table public.class_session_plans enable row level security;
alter table public.class_session_plan_lessons enable row level security;
revoke all on public.level_session_plans, public.level_session_plan_lessons, public.class_session_plans, public.class_session_plan_lessons from anon;
revoke insert, update, delete, truncate on public.level_session_plans, public.level_session_plan_lessons, public.class_session_plans, public.class_session_plan_lessons from authenticated;
grant select on public.level_session_plans, public.level_session_plan_lessons, public.class_session_plans, public.class_session_plan_lessons to authenticated;
create policy lsp_read  on public.level_session_plans for select to authenticated using (public.is_staff());
create policy lspl_read on public.level_session_plan_lessons for select to authenticated using (public.is_staff());
create policy csp_read  on public.class_session_plans for select to authenticated using (
  public.is_ops() or public.is_class_teacher(class_id) or public.supervises_class(class_id));
create policy cspl_read on public.class_session_plan_lessons for select to authenticated using (
  exists (select 1 from public.class_session_plans p where p.id = plan_id
          and (public.is_ops() or public.is_class_teacher(p.class_id) or public.supervises_class(p.class_id))));

-- ---------------------------------------------------------------------------
-- Tanggal rencana: N sesi dari tanggal mulai mengikuti slot mingguan, melewati libur
-- ---------------------------------------------------------------------------
create or replace function public.fn_plan_session_dates(p_schedule jsonb, p_starts date, p_count int, p_tz text default 'Asia/Jakarta')
returns table (seq int, start_at timestamptz, end_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  v_day date := p_starts;
  v_slot jsonb;
  n int := 0;
begin
  if p_starts is null or coalesce(p_count, 0) < 1 or jsonb_typeof(p_schedule) <> 'array' or jsonb_array_length(p_schedule) = 0 then
    return;
  end if;
  while n < p_count and v_day <= p_starts + 731 loop
    if not exists (select 1 from public.holidays h where h.day = v_day) then
      for v_slot in select x.value from jsonb_array_elements(p_schedule) x order by x.value->>'time' loop
        exit when n >= p_count;
        if (v_slot->>'weekday')::int = extract(dow from v_day)::int then
          n := n + 1;
          seq := n;
          start_at := (v_day + (v_slot->>'time')::time) at time zone coalesce(p_tz, 'Asia/Jakarta');
          end_at := start_at + make_interval(mins => coalesce((v_slot->>'minutes')::int, 90));
          return next;
        end if;
      end loop;
    end if;
    v_day := v_day + 1;
  end loop;
end $$;

-- Kelas kelompok baru tanpa tanggal selesai → pakai jumlah sesi level; tanggal selesai dihitung.
create or replace function public.class_session_count_defaults()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_end timestamptz;
begin
  if tg_op = 'INSERT' and new.format = 'group' and new.session_count is null and new.ends_on is null then
    select session_count into new.session_count from public.levels where id = new.level_id;
  end if;
  if new.session_count is not null and new.starts_on is not null then
    select max(d.start_at) into v_end from public.fn_plan_session_dates(new.schedule, new.starts_on, new.session_count, new.schedule_timezone) d;
    if v_end is not null then new.ends_on := (v_end at time zone new.schedule_timezone)::date; end if;
  end if;
  return new;
end $$;
create trigger classes_session_count before insert or update of schedule, starts_on, session_count on public.classes
  for each row execute function public.class_session_count_defaults();

-- Nomor sesi otomatis bila tidak diisi (sesi privat dari booking, sesi tambahan manual)
create or replace function public.sessions_assign_seq()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.seq is null then
    perform pg_advisory_xact_lock(hashtext('sessions_seq:' || new.class_id::text));
    select coalesce(max(seq), 0) + 1 into new.seq from public.sessions where class_id = new.class_id;
  end if;
  return new;
end $$;
create trigger sessions_seq before insert on public.sessions for each row execute function public.sessions_assign_seq();

-- ---------------------------------------------------------------------------
-- Salin template rencana sesi level ke kelas
-- ---------------------------------------------------------------------------
create or replace function public.fn_copy_level_session_plans(p_class uuid)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with ins as (
    insert into public.class_session_plans (class_id, seq, title, summary, objectives, body_md, source_plan_id)
    select p_class, lp.seq, lp.title, lp.summary, lp.objectives, lp.body_md, lp.id
      from public.level_session_plans lp
      join public.classes c on c.level_id = lp.level_id and c.id = p_class
    on conflict (class_id, seq) do nothing
    returning id, source_plan_id
  )
  insert into public.class_session_plan_lessons (plan_id, lesson_id, sort_order)
  select ins.id, l.lesson_id, l.sort_order from ins join public.level_session_plan_lessons l on l.plan_id = ins.source_plan_id;
  select count(*) into n from public.class_session_plans where class_id = p_class;
  return n;
end $$;

create or replace function public.classes_copy_plans()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.format = 'group' then perform public.fn_copy_level_session_plans(new.id); end if;
  return null;
end $$;
create trigger classes_copy_plans after insert on public.classes for each row execute function public.classes_copy_plans();

-- ---------------------------------------------------------------------------
-- Generator sesi (menggantikan 0008): mode N sesi bila session_count terisi.
-- Sesi yang dipertahankan (berpresensi/bertugas/lampau) menjaga nomornya; nomor yang
-- kosong diisi berurutan dengan tanggal berikutnya.
-- ---------------------------------------------------------------------------
create or replace function public.fn_generate_sessions(p_class uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_c public.classes;
  v_day date;
  v_slot jsonb;
  v_start timestamptz;
  v_missing int[];
  v_d record;
  i int := 1;
  n int := 0;
begin
  select * into v_c from public.classes where id = p_class;
  if v_c.format <> 'group' or v_c.starts_on is null then return 0; end if;

  if v_c.session_count is not null then
    select coalesce(array_agg(g order by g), '{}') into v_missing
      from generate_series(1, v_c.session_count) g
     where not exists (select 1 from public.sessions s where s.class_id = p_class and s.seq = g and s.status <> 'cancelled');
    if cardinality(v_missing) = 0 then return 0; end if;
    for v_d in
      select d.start_at, d.end_at
        from public.fn_plan_session_dates(v_c.schedule, greatest(v_c.starts_on, (now() at time zone v_c.schedule_timezone)::date),
                                          v_c.session_count * 2 + 14, v_c.schedule_timezone) d
       where d.start_at > now()
         and not exists (select 1 from public.sessions s where s.class_id = p_class and s.start_at = d.start_at and s.status <> 'cancelled')
       order by d.start_at
    loop
      exit when i > cardinality(v_missing);
      insert into public.sessions (class_id, teacher_id, start_at, end_at, seq)
      values (p_class, v_c.teacher_id, v_d.start_at, v_d.end_at, v_missing[i]);
      i := i + 1;
      n := n + 1;
    end loop;
    update public.classes
       set ends_on = (select (max(s.start_at) at time zone v_c.schedule_timezone)::date
                        from public.sessions s where s.class_id = p_class and s.status <> 'cancelled')
     where id = p_class;
  else
    if v_c.ends_on is null then return 0; end if;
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
  end if;

  if v_c.quota_deadline is null then
    update public.classes set quota_deadline = (select min(start_at) from public.sessions where class_id = p_class and status <> 'cancelled')
                                               - make_interval(days => (public.setting('group_class.quota_deadline_days'))::int)
     where id = p_class;
  end if;
  return n;
exception when exclusion_violation then
  perform public.nhw_raise('TEACHER_OVERLAP', 'Jadwal bertumpuk dengan sesi lain pengajar ini');
  return 0;
end $$;

-- ---------------------------------------------------------------------------
-- Ubah jadwal (menggantikan 0013): + jumlah sesi
-- ---------------------------------------------------------------------------
drop function if exists public.rpc_update_class_schedule(uuid, jsonb, date, date);
create or replace function public.rpc_update_class_schedule(p_class uuid, p_schedule jsonb, p_starts date, p_ends date default null, p_count int default null)
returns int language plpgsql security definer set search_path = public as $$
declare v_c public.classes; v_slot jsonb; n int; v_count int;
begin
  if not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya admin'); end if;
  select * into v_c from public.classes where id = p_class for update;
  if not found or v_c.format <> 'group' then perform public.nhw_raise('NOT_FOUND', 'Kelas kelompok tidak ditemukan'); end if;
  if v_c.status not in ('draft', 'open', 'confirmed', 'not_met') then
    perform public.nhw_raise('LOCKED', 'Jadwal kelas yang sudah berjalan tidak dapat diubah; gunakan substitusi per sesi');
  end if;
  v_count := coalesce(p_count, v_c.session_count);
  if p_starts is null then perform public.nhw_raise('BAD_INPUT', 'Tanggal mulai wajib diisi'); end if;
  if v_count is not null and v_count not between 1 and 60 then perform public.nhw_raise('BAD_INPUT', 'Jumlah sesi 1–60'); end if;
  if v_count is null and (p_ends is null or p_ends < p_starts) then
    perform public.nhw_raise('BAD_INPUT', 'Tanggal selesai harus setelah tanggal mulai');
  end if;
  if jsonb_typeof(p_schedule) <> 'array' or jsonb_array_length(p_schedule) = 0 then
    perform public.nhw_raise('BAD_INPUT', 'Minimal satu slot jadwal');
  end if;
  for v_slot in select * from jsonb_array_elements(p_schedule) loop
    if (v_slot->>'weekday')::int not between 0 and 6 or (v_slot->>'time') !~ '^\d{2}:\d{2}$'
       or not (public.setting('group_class.session_minutes') @> to_jsonb(coalesce((v_slot->>'minutes')::int, 0))) then
      perform public.nhw_raise('BAD_INPUT', 'Slot jadwal tidak valid (hari, jam, atau durasi)');
    end if;
  end loop;

  delete from public.sessions s
   where s.class_id = p_class and s.status = 'scheduled' and s.start_at > now()
     and not exists (select 1 from public.attendance a where a.session_id = s.id)
     and not exists (select 1 from public.assignments a where a.session_id = s.id);
  update public.classes set schedule = p_schedule, starts_on = p_starts, session_count = v_count,
         ends_on = case when v_count is null then p_ends else ends_on end,
         quota_deadline = case when status in ('draft', 'open') then null else quota_deadline end
   where id = p_class;
  n := 0;
  if v_c.status <> 'draft' then n := public.fn_generate_sessions(p_class); end if;
  perform public.log_audit('CLASS_SCHEDULE_CHANGED', 'classes', p_class::text, null,
                           jsonb_build_object('schedule', p_schedule, 'starts', p_starts, 'ends', p_ends, 'count', v_count, 'sessions', n));
  return n;
end $$;

-- ---------------------------------------------------------------------------
-- Simpan rencana sesi (template level / per kelas)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_save_level_session_plan(
  p_level uuid, p_seq int, p_title text, p_summary text default null, p_objectives text default null,
  p_body text default null, p_lessons uuid[] default '{}'
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.has_any_role(array['admin', 'content_reviewer']::public.app_role[]) then
    perform public.nhw_raise('FORBIDDEN', 'Hanya admin/tim kurikulum');
  end if;
  if p_seq is null or p_seq not between 1 and 60 then perform public.nhw_raise('BAD_INPUT', 'Nomor sesi 1–60'); end if;
  if coalesce(trim(p_title), '') = '' then
    delete from public.level_session_plans where level_id = p_level and seq = p_seq;
    return null;
  end if;
  if exists (select 1 from unnest(coalesce(p_lessons, '{}')) x(id)
              where not exists (select 1 from public.lessons l join public.modules m on m.id = l.module_id
                                 where l.id = x.id and m.level_id = p_level)) then
    perform public.nhw_raise('BAD_INPUT', 'Materi tertaut harus berasal dari level yang sama');
  end if;
  insert into public.level_session_plans (level_id, seq, title, summary, objectives, body_md, updated_by)
  values (p_level, p_seq, trim(p_title), nullif(trim(p_summary), ''), nullif(trim(p_objectives), ''), nullif(p_body, ''), auth.uid())
  on conflict (level_id, seq) do update set title = excluded.title, summary = excluded.summary, objectives = excluded.objectives,
       body_md = excluded.body_md, updated_by = excluded.updated_by
  returning id into v_id;
  delete from public.level_session_plan_lessons where plan_id = v_id;
  insert into public.level_session_plan_lessons (plan_id, lesson_id, sort_order)
  select v_id, x.id, x.ord::int from unnest(coalesce(p_lessons, '{}')) with ordinality x(id, ord) on conflict do nothing;
  return v_id;
end $$;

create or replace function public.rpc_save_class_session_plan(
  p_class uuid, p_seq int, p_title text, p_summary text default null, p_objectives text default null,
  p_body text default null, p_lessons uuid[] default '{}'
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_level uuid;
begin
  if not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya admin'); end if;
  select level_id into v_level from public.classes where id = p_class;
  if v_level is null then perform public.nhw_raise('NOT_FOUND', 'Kelas tidak ditemukan'); end if;
  if p_seq is null or p_seq not between 1 and 60 then perform public.nhw_raise('BAD_INPUT', 'Nomor sesi 1–60'); end if;
  if coalesce(trim(p_title), '') = '' then perform public.nhw_raise('BAD_INPUT', 'Judul sesi wajib diisi'); end if;
  if exists (select 1 from unnest(coalesce(p_lessons, '{}')) x(id)
              where not exists (select 1 from public.lessons l join public.modules m on m.id = l.module_id
                                 where l.id = x.id and m.level_id = v_level)) then
    perform public.nhw_raise('BAD_INPUT', 'Materi tertaut harus berasal dari level kelas');
  end if;
  insert into public.class_session_plans (class_id, seq, title, summary, objectives, body_md, updated_by)
  values (p_class, p_seq, trim(p_title), nullif(trim(p_summary), ''), nullif(trim(p_objectives), ''), nullif(p_body, ''), auth.uid())
  on conflict (class_id, seq) do update set title = excluded.title, summary = excluded.summary, objectives = excluded.objectives,
       body_md = excluded.body_md, updated_by = excluded.updated_by
  returning id into v_id;
  delete from public.class_session_plan_lessons where plan_id = v_id;
  insert into public.class_session_plan_lessons (plan_id, lesson_id, sort_order)
  select v_id, x.id, x.ord::int from unnest(coalesce(p_lessons, '{}')) with ordinality x(id, ord) on conflict do nothing;
  perform public.log_audit('CLASS_SESSION_PLAN_SAVED', 'classes', p_class::text, null, jsonb_build_object('seq', p_seq, 'title', p_title));
  return v_id;
end $$;

create or replace function public.rpc_reset_class_session_plans(p_class uuid)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya admin'); end if;
  delete from public.class_session_plans where class_id = p_class;
  n := public.fn_copy_level_session_plans(p_class);
  perform public.log_audit('CLASS_SESSION_PLANS_RESET', 'classes', p_class::text, null, jsonb_build_object('plans', n));
  return n;
end $$;

-- ---------------------------------------------------------------------------
-- Garis besar sesi untuk murid/wali/pengajar/publik. Isi materi hanya untuk yang
-- berhak dan (bagi peserta) setelah jendela buka.
-- ---------------------------------------------------------------------------
create or replace function public.rpc_class_session_outline(p_class uuid)
returns table (
  seq int, session_id uuid, start_at timestamptz, end_at timestamptz, status text,
  title text, summary text, objectives text, body_md text, lessons jsonb, unlocked boolean, unlock_at timestamptz
) language plpgsql stable security definer set search_path = public as $$
declare
  v_c public.classes;
  v_full boolean;
  v_member boolean;
  v_hours int := coalesce((public.setting('class.session_material_unlock_hours'))::int, 24);
begin
  select * into v_c from public.classes where id = p_class;
  if not found then return; end if;
  v_full := auth.uid() is not null and (public.is_ops() or public.is_class_teacher(p_class) or public.supervises_class(p_class));
  v_member := auth.uid() is not null and (public.is_class_member(p_class)
              or exists (select 1 from public.class_members m where m.class_id = p_class and m.status in ('active', 'completed')
                         and public.is_guardian_of(m.user_id)));
  if not v_full and not v_member and not (v_c.format = 'group' and v_c.status in ('open', 'confirmed', 'running')) then
    return;
  end if;

  return query
  with base as (
    select s.seq as b_seq, s.id as b_sid, s.start_at as b_start, s.end_at as b_end, s.status::text as b_status
      from public.sessions s where s.class_id = p_class and s.seq is not null
    union all
    -- Kelas belum punya sesi (draf) → tanggal rencana
    select d.seq, null::uuid, d.start_at, d.end_at, 'planned'
      from public.fn_plan_session_dates(v_c.schedule, v_c.starts_on, v_c.session_count, v_c.schedule_timezone) d
     where v_c.session_count is not null
       and not exists (select 1 from public.sessions s where s.class_id = p_class)
  ), r_all as (
    select b.*, p.id as plan_id, p.title as p_title, p.summary as p_summary, p.objectives as p_obj, p.body_md as p_body,
           (v_full or (v_member and (b.b_status = 'completed' or b.b_start - make_interval(hours => v_hours) <= now()))) as is_open
      from base b left join public.class_session_plans p on p.class_id = p_class and p.seq = b.b_seq
  )
  select r.b_seq, case when v_full or v_member then r.b_sid end, r.b_start, r.b_end, r.b_status,
         coalesce(r.p_title, 'Sesi ' || r.b_seq), r.p_summary,
         case when r.is_open then r.p_obj end,
         case when r.is_open then r.p_body end,
         case when r.is_open then coalesce((
           select jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title, 'kind', l.kind, 'est_minutes', l.est_minutes) order by pl.sort_order)
             from public.class_session_plan_lessons pl join public.lessons l on l.id = pl.lesson_id
            where pl.plan_id = r.plan_id and (l.status = 'published' or v_full)), '[]'::jsonb) end,
         r.is_open,
         r.b_start - make_interval(hours => v_hours)
    from r_all r
   order by r.b_seq, r.b_start;
end $$;

-- ---------------------------------------------------------------------------
-- Teman sekelas (menggantikan 0011): peserta baru melihat setelah kelas dikonfirmasi
-- ---------------------------------------------------------------------------
create or replace function public.fn_classmates_visible(p_class uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.classes c
     where c.id = p_class
       and (c.format = 'private' or c.status::text in (
             select jsonb_array_elements_text(coalesce(public.setting('class.classmates_visible_statuses'), '["confirmed","running","completed"]'::jsonb)))))
$$;

create or replace function public.rpc_classmates(p_class uuid)
returns table (first_name text) language sql stable security definer set search_path = public as $$
  select split_part(p.full_name, ' ', 1) from public.class_members m join public.profiles p on p.id = m.user_id
   where m.class_id = p_class and m.status = 'active'
     and (public.is_ops() or public.is_class_teacher(p_class) or public.supervises_class(p_class)
          or ((public.is_class_member(p_class)
               or exists (select 1 from public.class_members g where g.class_id = p_class and g.status in ('active', 'completed')
                          and public.is_guardian_of(g.user_id)))
              and public.fn_classmates_visible(p_class)))
   order by 1
$$;

-- ---------------------------------------------------------------------------
-- Rekap pendaftaran per periode (admin)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_admin_enrollment_summary(
  p_from date, p_to date, p_level uuid default null, p_status public.class_status default null
) returns table (
  class_id uuid, code text, title text, level_number int, level_title text, teacher_name text, segment text, learning_group text,
  schedule jsonb, starts_on date, ends_on date, session_count int, capacity int, min_quota int,
  active int, held int, waitlisted int, seats_left int, quota_deadline timestamptz, status text, quota_met boolean
) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya admin'); end if;
  return query
  select c.id, c.code, c.title, lv.number, lv.title, tp.display_name, c.segment::text, c.learning_group::text,
         c.schedule, c.starts_on, c.ends_on,
         coalesce(c.session_count, (select count(*)::int from public.sessions s where s.class_id = c.id and s.status <> 'cancelled')),
         c.capacity, c.min_quota, m.active, m.held, w.waiting,
         greatest(c.capacity - m.active - m.held, 0), c.quota_deadline, c.status::text, m.active >= c.min_quota
    from public.classes c
    join public.levels lv on lv.id = c.level_id
    join public.teacher_profiles tp on tp.user_id = c.teacher_id
    cross join lateral (
      select count(*) filter (where cm.status = 'active')::int as active,
             count(*) filter (where cm.status = 'held' and cm.hold_expires_at > now())::int as held
        from public.class_members cm where cm.class_id = c.id) m
    cross join lateral (
      select count(*)::int as waiting from public.waitlist_entries we
       where we.class_id = c.id and we.status in ('waiting', 'offered')) w
   where c.format = 'group'
     and c.starts_on between p_from and p_to
     and (p_level is null or c.level_id = p_level)
     and (p_status is null or c.status = p_status)
   order by c.starts_on, c.title;
end $$;

-- ---------------------------------------------------------------------------
-- Hak eksekusi
-- ---------------------------------------------------------------------------
revoke execute on function public.fn_plan_session_dates(jsonb, date, int, text), public.fn_copy_level_session_plans(uuid),
  public.fn_classmates_visible(uuid), public.class_session_count_defaults(), public.sessions_assign_seq(), public.classes_copy_plans()
  from public, anon, authenticated;
revoke execute on function public.fn_generate_sessions(uuid) from public, anon, authenticated;
grant execute on function public.fn_generate_sessions(uuid), public.fn_copy_level_session_plans(uuid) to service_role;
revoke execute on function public.rpc_update_class_schedule(uuid, jsonb, date, date, int),
  public.rpc_save_level_session_plan(uuid, int, text, text, text, text, uuid[]),
  public.rpc_save_class_session_plan(uuid, int, text, text, text, text, uuid[]),
  public.rpc_reset_class_session_plans(uuid), public.rpc_classmates(uuid),
  public.rpc_admin_enrollment_summary(date, date, uuid, public.class_status),
  public.rpc_class_session_outline(uuid) from public, anon;
grant execute on function public.rpc_update_class_schedule(uuid, jsonb, date, date, int),
  public.rpc_save_level_session_plan(uuid, int, text, text, text, text, uuid[]),
  public.rpc_save_class_session_plan(uuid, int, text, text, text, text, uuid[]),
  public.rpc_reset_class_session_plans(uuid), public.rpc_classmates(uuid),
  public.rpc_admin_enrollment_summary(date, date, uuid, public.class_status),
  public.rpc_class_session_outline(uuid) to authenticated;
-- Silabus kelas tampil di halaman publik (judul & ringkasan saja)
grant execute on function public.rpc_class_session_outline(uuid) to anon;
