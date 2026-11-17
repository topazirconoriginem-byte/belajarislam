-- =============================================================================
-- 0013 Enhancement: latin & terjemah, deskripsi kompetensi, opsi katalog,
--      RPC tabel pengguna admin, ubah jadwal kelas, durasi privat dari kebijakan
-- =============================================================================

-- Teks Arab selalu disertai latin + arti
alter table public.quran_ayahs add column if not exists translit text;
alter table public.quran_ayahs add column if not exists translation_id text;
alter table public.placement_passages add column if not exists translit text;
alter table public.placement_passages add column if not exists translation_id text;
alter table public.competencies add column if not exists description text;

update public.competencies set description = d.description from (values
  ('huruf_harakat', 'Mengenali bentuk huruf Arab dan tanda bacanya (fathah, kasrah, dhammah).'),
  ('makharij',      'Tempat keluarnya bunyi huruf — dari tenggorokan, lidah, bibir, atau hidung.'),
  ('sifat',         'Karakter bunyi huruf, misalnya tebal-tipis, berdesis, atau memantul.'),
  ('tajwid',        'Aturan membaca seperti dengung (ghunnah), samar (ikhfa), dan lebur (idgham).'),
  ('mad',           'Panjang-pendek bacaan; berapa ketukan sebuah huruf dipanjangkan.'),
  ('kelancaran',    'Membaca bersambung dengan tenang tanpa banyak terhenti atau mengulang.'),
  ('waqaf',         'Tahu di mana berhenti dan dari mana memulai lagi tanpa merusak makna.')
) as d(code, description) where competencies.code = d.code and competencies.description is null;

-- Latin + arti untuk potongan tes penempatan bawaan
update public.placement_passages set translit = v.translit, translation_id = v.tr
  from (values
    (0, 'alif, ba, ta, tsa, jim, ha, kha, dal, dzal, ra, zai, sin, syin, shad', 'Urutan huruf hijaiyah (huruf Arab).'),
    (1, 'ba bi bu, ta ti tu, kataba, jalasa', 'Latihan tanda baca: "kataba" = ia menulis, "jalasa" = ia duduk.'),
    (2, 'bismillāhir-raḥmānir-raḥīm', 'Dengan nama Allah Yang Maha Pengasih, Maha Penyayang.'),
    (3, 'qul huwallāhu aḥad', 'Katakanlah: Dialah Allah, Yang Maha Esa.'),
    (4, 'al-ḥamdu lillāhi rabbil-‘ālamīn', 'Segala puji bagi Allah, Tuhan seluruh alam.')
  ) as v(tier, translit, tr)
 where placement_passages.tier = v.tier and placement_passages.translit is null;

-- Opsi katalog yang bisa diubah admin
insert into public.policy_settings (key, value, description) values
  ('private.session_minutes', '[45, 60, 90]', 'Pilihan durasi sesi privat (menit)'),
  ('group_class.session_minutes', '[60, 75, 90]', 'Pilihan durasi sesi kelas kelompok (menit)')
on conflict (key) do nothing;

create index if not exists orders_created_idx on public.orders (created_at desc);

-- Durasi privat divalidasi terhadap kebijakan, bukan daftar tetap
do $$
declare d text;
begin
  d := pg_get_functiondef('public.rpc_book_private(uuid,uuid,uuid,timestamptz,int,int)'::regprocedure);
  if position('p_minutes not in (30, 45, 60, 75, 90)' in d) > 0 then
    execute replace(d, 'p_minutes not in (30, 45, 60, 75, 90)',
      'not (public.setting(''private.session_minutes'') @> to_jsonb(p_minutes))');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Tabel pengguna admin: filter peran/status/tipe, cari, urut, paginasi server-side
-- ---------------------------------------------------------------------------
create or replace function public.rpc_admin_users(
  p_q text default null, p_role public.app_role default null, p_status public.account_status default null,
  p_account_type public.account_type default null, p_sort text default 'created_at', p_desc boolean default true,
  p_limit int default 20, p_offset int default 0
) returns table (
  id uuid, full_name text, email text, account_type public.account_type, learning_group public.learning_group,
  status public.account_status, created_at timestamptz, roles text[], total bigint
) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya admin'); end if;
  return query
  with base as (
    select p.*, coalesce((select array_agg(r.role::text order by r.role) from public.user_roles r where r.user_id = p.id), '{}') as roles
      from public.profiles p
     where (p_q is null or p_q = '' or p.full_name ilike '%' || p_q || '%' or p.email ilike '%' || p_q || '%')
       and (p_role is null or exists (select 1 from public.user_roles r where r.user_id = p.id and r.role = p_role))
       and (p_status is null or p.status = p_status)
       and (p_account_type is null or p.account_type = p_account_type)
  )
  select b.id, b.full_name, b.email, b.account_type, b.learning_group, b.status, b.created_at, b.roles, count(*) over ()
    from base b
   order by
     case when p_sort = 'full_name' and not p_desc then lower(b.full_name) end asc,
     case when p_sort = 'full_name' and p_desc then lower(b.full_name) end desc,
     case when p_sort = 'email' and not p_desc then lower(b.email) end asc,
     case when p_sort = 'email' and p_desc then lower(b.email) end desc,
     case when p_sort = 'created_at' and not p_desc then b.created_at end asc,
     case when p_sort = 'created_at' and p_desc then b.created_at end desc,
     b.id
   limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end $$;

-- ---------------------------------------------------------------------------
-- Ubah jadwal/tanggal kelas kelompok: sesi mendatang tanpa presensi dihapus lalu dibuat ulang
-- ---------------------------------------------------------------------------
create or replace function public.rpc_update_class_schedule(p_class uuid, p_schedule jsonb, p_starts date, p_ends date)
returns int language plpgsql security definer set search_path = public as $$
declare v_c public.classes; v_slot jsonb; n int;
begin
  if not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya admin'); end if;
  select * into v_c from public.classes where id = p_class for update;
  if not found or v_c.format <> 'group' then perform public.nhw_raise('NOT_FOUND', 'Kelas kelompok tidak ditemukan'); end if;
  if v_c.status not in ('draft', 'open', 'confirmed', 'not_met') then
    perform public.nhw_raise('LOCKED', 'Jadwal kelas yang sudah berjalan tidak dapat diubah; gunakan substitusi per sesi');
  end if;
  if p_ends < p_starts then perform public.nhw_raise('BAD_INPUT', 'Tanggal selesai harus setelah tanggal mulai'); end if;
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
  update public.classes set schedule = p_schedule, starts_on = p_starts, ends_on = p_ends,
         quota_deadline = case when status in ('draft', 'open') then null else quota_deadline end
   where id = p_class;
  n := 0;
  if v_c.status <> 'draft' then n := public.fn_generate_sessions(p_class); end if;
  perform public.log_audit('CLASS_SCHEDULE_CHANGED', 'classes', p_class::text, null,
                           jsonb_build_object('schedule', p_schedule, 'starts', p_starts, 'ends', p_ends, 'sessions', n));
  return n;
end $$;

revoke execute on function public.rpc_admin_users(text, public.app_role, public.account_status, public.account_type, text, boolean, int, int),
  public.rpc_update_class_schedule(uuid, jsonb, date, date) from public, anon;
grant execute on function public.rpc_admin_users(text, public.app_role, public.account_status, public.account_type, text, boolean, int, int),
  public.rpc_update_class_schedule(uuid, jsonb, date, date) to authenticated;
