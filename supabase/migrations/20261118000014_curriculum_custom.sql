-- =============================================================================
-- 0014 Kurikulum yang bisa dikustom: pustaka kompetensi, template rubrik,
--      rubrik per level (wajib/min skor/urutan), terapkan & simpan template
-- =============================================================================

-- Kompetensi: bisa ditambah/diedit tim kurikulum; dinonaktifkan (bukan dihapus) bila sudah dipakai menilai
alter table public.competencies add column if not exists active boolean not null default true;
alter table public.competencies add column if not exists created_by uuid references public.profiles (id);
alter table public.competencies add column if not exists created_at timestamptz not null default now();
alter table public.level_competencies add column if not exists sort_order int not null default 0;

grant insert, update on public.competencies to authenticated;
create policy competencies_author on public.competencies for all to authenticated
  using (public.has_any_role(array['admin','content_reviewer']::public.app_role[]))
  with check (public.has_any_role(array['admin','content_reviewer']::public.app_role[]));

-- Deskriptor skala 1–4 bawaan untuk kompetensi sistem yang belum punya
update public.competencies set descriptors = jsonb_build_object(
  '1', 'Belum: masih sering keliru, perlu dibimbing langsung',
  '2', 'Berkembang: benar sebagian, kesalahan masih berulang',
  '3', 'Cakap: umumnya benar, kesalahan kecil dan jarang',
  '4', 'Mahir: konsisten benar dan stabil tanpa bantuan')
 where descriptors = '{}'::jsonb;

-- ---------------------------------------------------------------------------
-- Template rubrik
-- ---------------------------------------------------------------------------
create table public.rubric_templates (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text,
  is_system   boolean not null default false,
  created_by  uuid references public.profiles (id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create table public.rubric_template_items (
  template_id   uuid not null references public.rubric_templates (id) on delete cascade,
  competency_id uuid not null references public.competencies (id),
  required      boolean not null default true,
  min_score     int not null default 3 check (min_score between 1 and 4),
  sort_order    int not null default 0,
  primary key (template_id, competency_id)
);
create trigger rubric_templates_touch before update on public.rubric_templates for each row execute function public.touch_updated_at();

alter table public.rubric_templates enable row level security;
alter table public.rubric_template_items enable row level security;
grant select on public.rubric_templates, public.rubric_template_items to authenticated;
grant insert, update, delete on public.rubric_templates, public.rubric_template_items to authenticated;
create policy rubric_tpl_read on public.rubric_templates for select to authenticated using (public.is_staff());
create policy rubric_tpl_items_read on public.rubric_template_items for select to authenticated using (public.is_staff());
-- Template sistem hanya bisa diubah super admin; template buatan sendiri oleh tim kurikulum
create policy rubric_tpl_write on public.rubric_templates for all to authenticated
  using (public.has_any_role(array['admin','content_reviewer']::public.app_role[]) and (not is_system or public.has_role('super_admin')))
  with check (public.has_any_role(array['admin','content_reviewer']::public.app_role[]) and (not is_system or public.has_role('super_admin')));
create policy rubric_tpl_items_write on public.rubric_template_items for all to authenticated
  using (exists (select 1 from public.rubric_templates t where t.id = template_id
                  and public.has_any_role(array['admin','content_reviewer']::public.app_role[]) and (not t.is_system or public.has_role('super_admin'))))
  with check (exists (select 1 from public.rubric_templates t where t.id = template_id
                  and public.has_any_role(array['admin','content_reviewer']::public.app_role[]) and (not t.is_system or public.has_role('super_admin'))));

-- Template bawaan
with t as (
  insert into public.rubric_templates (name, description, is_system) values
    ('Dasar — huruf & makhraj', 'Untuk level pengenalan: bentuk huruf, tanda baca, dan tempat keluar huruf.', true),
    ('Menengah — tajwid inti', 'Makhraj, sifat huruf, hukum tajwid, dan panjang-pendek (mad).', true),
    ('Lanjut — kelancaran & waqaf', 'Membaca lancar dengan tajwid terjaga serta tepat berhenti-memulai.', true),
    ('Lengkap — semua kompetensi', 'Semua kompetensi inti; cocok untuk ujian kenaikan level akhir.', true)
  returning id, name
)
insert into public.rubric_template_items (template_id, competency_id, required, min_score, sort_order)
select t.id, c.id, x.required, x.min_score, c.sort_order
  from t
  join (values
    ('Dasar — huruf & makhraj', 'huruf_harakat', true, 3), ('Dasar — huruf & makhraj', 'makharij', true, 2),
    ('Menengah — tajwid inti', 'makharij', true, 3), ('Menengah — tajwid inti', 'sifat', true, 2),
    ('Menengah — tajwid inti', 'tajwid', true, 3), ('Menengah — tajwid inti', 'mad', true, 3),
    ('Lanjut — kelancaran & waqaf', 'tajwid', true, 3), ('Lanjut — kelancaran & waqaf', 'mad', true, 3),
    ('Lanjut — kelancaran & waqaf', 'kelancaran', true, 3), ('Lanjut — kelancaran & waqaf', 'waqaf', true, 3),
    ('Lengkap — semua kompetensi', 'huruf_harakat', true, 3), ('Lengkap — semua kompetensi', 'makharij', true, 3),
    ('Lengkap — semua kompetensi', 'sifat', true, 3), ('Lengkap — semua kompetensi', 'tajwid', true, 3),
    ('Lengkap — semua kompetensi', 'mad', true, 3), ('Lengkap — semua kompetensi', 'kelancaran', true, 3),
    ('Lengkap — semua kompetensi', 'waqaf', false, 2)
  ) as x(tname, code, required, min_score) on x.tname = t.name
  join public.competencies c on c.code = x.code;

-- ---------------------------------------------------------------------------
-- Terapkan template ke level / simpan rubrik level sebagai template
-- ---------------------------------------------------------------------------
create or replace function public.rpc_apply_rubric_template(p_level uuid, p_template uuid, p_replace boolean default true)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.has_any_role(array['admin','content_reviewer']::public.app_role[]) then
    perform public.nhw_raise('FORBIDDEN', 'Hanya admin atau tim kurikulum');
  end if;
  if not exists (select 1 from public.levels where id = p_level) then perform public.nhw_raise('NOT_FOUND', 'Level tidak ditemukan'); end if;
  if not exists (select 1 from public.rubric_template_items where template_id = p_template) then
    perform public.nhw_raise('BAD_INPUT', 'Template kosong atau tidak ditemukan');
  end if;
  if p_replace then delete from public.level_competencies where level_id = p_level; end if;
  insert into public.level_competencies (level_id, competency_id, required, min_score, sort_order)
  select p_level, i.competency_id, i.required, i.min_score, i.sort_order
    from public.rubric_template_items i join public.competencies c on c.id = i.competency_id and c.active
   where i.template_id = p_template
  on conflict (level_id, competency_id) do update set required = excluded.required, min_score = excluded.min_score, sort_order = excluded.sort_order;
  get diagnostics n = row_count;
  perform public.log_audit('RUBRIC_TEMPLATE_APPLIED', 'levels', p_level::text, null,
                           jsonb_build_object('template', p_template, 'replace', p_replace, 'items', n));
  return n;
end $$;

create or replace function public.rpc_save_level_rubric_as_template(p_level uuid, p_name text, p_description text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.has_any_role(array['admin','content_reviewer']::public.app_role[]) then
    perform public.nhw_raise('FORBIDDEN', 'Hanya admin atau tim kurikulum');
  end if;
  if coalesce(trim(p_name), '') = '' then perform public.nhw_raise('BAD_INPUT', 'Nama template wajib diisi'); end if;
  if not exists (select 1 from public.level_competencies where level_id = p_level) then
    perform public.nhw_raise('BAD_INPUT', 'Rubrik level masih kosong');
  end if;
  insert into public.rubric_templates (name, description, created_by) values (trim(p_name), p_description, auth.uid()) returning id into v_id;
  insert into public.rubric_template_items (template_id, competency_id, required, min_score, sort_order)
  select v_id, competency_id, required, min_score, sort_order from public.level_competencies where level_id = p_level;
  perform public.log_audit('RUBRIC_TEMPLATE_CREATED', 'rubric_templates', v_id::text, null, jsonb_build_object('from_level', p_level));
  return v_id;
end $$;

revoke execute on function public.rpc_apply_rubric_template(uuid, uuid, boolean),
  public.rpc_save_level_rubric_as_template(uuid, text, text) from public, anon;
grant execute on function public.rpc_apply_rubric_template(uuid, uuid, boolean),
  public.rpc_save_level_rubric_as_template(uuid, text, text) to authenticated;
