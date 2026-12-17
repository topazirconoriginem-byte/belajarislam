-- =============================================================================
-- 0033 — Katalog kelas untuk pengunjung tanpa login.
-- Policy lama merujuk class_members, tabel yang tidak boleh dibaca anon, sehingga setiap
-- pembacaan `classes` oleh anon ditolak. Dipisah: katalog publik & akses pengguna login.
-- Baris yang boleh dilihat tiap peran tidak berubah.
-- =============================================================================
drop policy classes_catalog on public.classes;
create policy classes_catalog on public.classes for select to anon, authenticated using (
  format = 'group' and status in ('open', 'confirmed', 'running'));
create policy classes_own on public.classes for select to authenticated using (
  public.is_class_member(id) or teacher_id = auth.uid() or public.is_class_teacher(id)
  or public.supervises_class(id) or public.is_ops()
  or exists (select 1 from public.class_members m where m.class_id = classes.id and public.is_guardian_of(m.user_id)));
