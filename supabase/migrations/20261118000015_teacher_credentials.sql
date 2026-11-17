-- =============================================================================
-- 0015 Kredibilitas pengajar: profil lengkap + dokumen kredensial terverifikasi
--      (sanad, ijazah, syahadah, pendidikan, pelatihan, penghargaan)
-- =============================================================================

alter table public.teacher_profiles
  add column if not exists headline         text,          -- mis. "Pengajar tahsin bersanad Hafs 'an 'Ashim"
  add column if not exists education        text,          -- riwayat pendidikan singkat
  add column if not exists experience_years int check (experience_years is null or experience_years between 0 and 80),
  add column if not exists teaching_since   int check (teaching_since is null or teaching_since between 1950 and 2100),
  add column if not exists specialties      text[] not null default '{}',
  add column if not exists languages        text[] not null default '{}',
  add column if not exists intro_video_url  text check (intro_video_url is null or intro_video_url ~ '^https://');

grant select (headline, education, experience_years, teaching_since, specialties, languages, intro_video_url)
  on public.teacher_profiles to anon;

-- Kredensial: jenis, nomor, masa berlaku, dokumen bukti (privat), status verifikasi
alter table public.teacher_certifications
  add column if not exists kind            text not null default 'training'
    check (kind in ('sanad', 'ijazah', 'syahadah', 'education', 'training', 'award', 'other')),
  add column if not exists credential_number text,
  add column if not exists description     text,
  add column if not exists valid_until     date,
  add column if not exists document_path   text,           -- bucket privat `credentials`
  add column if not exists document_mime   text,
  add column if not exists is_public       boolean not null default true,
  add column if not exists status          text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  add column if not exists review_note     text,
  add column if not exists sort_order      int not null default 0,
  add column if not exists created_by      uuid references public.profiles (id),
  add column if not exists created_at      timestamptz not null default now();
update public.teacher_certifications set status = 'verified' where verified_at is not null and status = 'pending';
create index if not exists tcert_teacher_idx on public.teacher_certifications (teacher_id, sort_order);

-- Publik hanya melihat kredensial terverifikasi & ditandai publik; lokasi dokumen tidak pernah keluar ke anon
drop policy if exists tcert_read on public.teacher_certifications;
create policy tcert_read on public.teacher_certifications for select to anon, authenticated using (
  (status = 'verified' and is_public) or teacher_id = auth.uid() or public.is_ops() or public.supervises_teacher(teacher_id));
revoke select on public.teacher_certifications from anon;
grant select (id, teacher_id, kind, title, issuer, issued_on, valid_until, credential_number, description, verified_at, status, is_public, sort_order)
  on public.teacher_certifications to anon;
grant insert, update, delete on public.teacher_certifications to authenticated;
create policy tcert_admin on public.teacher_certifications for all to authenticated using (public.is_ops()) with check (public.is_ops());

-- Status hanya berubah lewat RPC verifikasi (bukan update langsung)
create or replace function public.guard_credential_status()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_setting('nhw.credential_review', true) is distinct from 'on' then
    if tg_op = 'INSERT' then
      new.status := 'pending'; new.verified_at := null; new.verified_by := null;
    elsif new.status is distinct from old.status or new.verified_at is distinct from old.verified_at then
      raise exception 'NHW_REVIEW_REQUIRED: Status kredensial hanya diubah lewat verifikasi' using errcode = 'P0001';
    elsif (new.title, new.issuer, new.issued_on, new.credential_number, new.document_path, new.kind)
          is distinct from (old.title, old.issuer, old.issued_on, old.credential_number, old.document_path, old.kind) then
      -- Isi kredensial berubah → perlu diverifikasi ulang
      new.status := 'pending'; new.verified_at := null; new.verified_by := null;
    end if;
  end if;
  return new;
end $$;
create trigger tcert_status_guard before insert or update on public.teacher_certifications
  for each row execute function public.guard_credential_status();

create or replace function public.rpc_review_credential(p_id uuid, p_approve boolean, p_note text default null)
returns text language plpgsql security definer set search_path = public as $$
declare v_c public.teacher_certifications;
begin
  if not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya admin'); end if;
  select * into v_c from public.teacher_certifications where id = p_id for update;
  if not found then perform public.nhw_raise('NOT_FOUND', 'Kredensial tidak ditemukan'); end if;
  if not p_approve and coalesce(trim(p_note), '') = '' then perform public.nhw_raise('BAD_INPUT', 'Alasan penolakan wajib diisi'); end if;
  perform set_config('nhw.credential_review', 'on', true);
  update public.teacher_certifications
     set status = case when p_approve then 'verified' else 'rejected' end,
         verified_at = case when p_approve then now() end,
         verified_by = case when p_approve then auth.uid() end,
         review_note = p_note
   where id = p_id;
  perform public.log_audit(case when p_approve then 'CREDENTIAL_VERIFIED' else 'CREDENTIAL_REJECTED' end,
                           'teacher_certifications', p_id::text, v_c.teacher_id, jsonb_build_object('title', v_c.title, 'note', p_note));
  return case when p_approve then 'verified' else 'rejected' end;
end $$;
revoke execute on function public.rpc_review_credential(uuid, boolean, text) from public, anon;
grant execute on function public.rpc_review_credential(uuid, boolean, text) to authenticated;

-- Bucket dokumen kredensial (privat). Path: {teacher_id}/{credential_id}.{ext}
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('credentials', 'credentials', false, 5242880, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy credentials_ops on storage.objects for all to authenticated
  using (bucket_id = 'credentials' and public.is_ops())
  with check (bucket_id = 'credentials' and public.is_ops());
create policy credentials_own_read on storage.objects for select to authenticated
  using (bucket_id = 'credentials' and (storage.foldername(name))[1] = auth.uid()::text);
