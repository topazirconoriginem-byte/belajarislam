-- 0020 Posisi brand: Nahwa adalah platform belajar ngaji online, bukan lembaga.
-- Hanya mengganti teks yang terlihat pengguna (pesan error & deskripsi kebijakan); logika tidak berubah.

create or replace function public.rpc_review_lesson(p_lesson uuid, p_action text, p_note text default null)
returns public.content_status language plpgsql security definer set search_path = public as $$
declare v_l public.lessons; v_to public.content_status;
begin
  select * into v_l from public.lessons where id = p_lesson for update;
  perform set_config('nhw.lesson_review', 'on', true);
  case p_action
    when 'submit' then
      if v_l.status <> 'draft' or not public.is_staff() then perform public.nhw_raise('FORBIDDEN', 'Tidak dapat diajukan'); end if;
      update public.lessons set status = 'in_review', submitted_by = auth.uid() where id = p_lesson; v_to := 'in_review';
    when 'musyrif_ok' then
      if v_l.status <> 'in_review' or not public.has_role('musyrif') then perform public.nhw_raise('FORBIDDEN', 'Hanya musyrif'); end if;
      update public.lessons set musyrif_reviewed_by = auth.uid(), musyrif_reviewed_at = now() where id = p_lesson; v_to := 'in_review';
    when 'board_approve' then
      if v_l.status <> 'in_review' or v_l.musyrif_reviewed_by is null or not public.has_role('content_reviewer') then
        perform public.nhw_raise('FORBIDDEN', 'Butuh review musyrif lalu peninjau akhir');
      end if;
      if v_l.musyrif_reviewed_by = auth.uid() then perform public.nhw_raise('FORBIDDEN', 'Peninjau akhir harus berbeda dari musyrif'); end if;
      update public.lessons set status = 'approved', board_approved_by = auth.uid(), board_approved_at = now() where id = p_lesson; v_to := 'approved';
    when 'reject' then
      if v_l.status <> 'in_review' or not public.has_any_role(array['musyrif', 'content_reviewer']::public.app_role[]) then
        perform public.nhw_raise('FORBIDDEN', 'Tidak berwenang');
      end if;
      update public.lessons set status = 'draft', musyrif_reviewed_by = null, musyrif_reviewed_at = null where id = p_lesson; v_to := 'draft';
    when 'publish' then
      if v_l.status <> 'approved' or not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya admin, setelah disetujui'); end if;
      update public.lessons set status = 'published' where id = p_lesson; v_to := 'published';
      insert into public.content_versions (entity, entity_id, version, snapshot, status, reviewer_id, approved_at)
      values ('lesson', p_lesson, v_l.version, to_jsonb(v_l), 'published', v_l.board_approved_by, v_l.board_approved_at)
      on conflict do nothing;
    when 'revise' then
      if v_l.status not in ('published', 'approved') or not public.is_staff() then perform public.nhw_raise('FORBIDDEN', 'Tidak berwenang'); end if;
      update public.lessons set status = 'draft', version = version + 1, musyrif_reviewed_by = null, musyrif_reviewed_at = null,
             board_approved_by = null, board_approved_at = null where id = p_lesson; v_to := 'draft';
    when 'archive' then
      if not public.is_ops() then perform public.nhw_raise('FORBIDDEN', 'Hanya admin'); end if;
      update public.lessons set status = 'archived' where id = p_lesson; v_to := 'archived';
    else perform public.nhw_raise('BAD_INPUT', 'Aksi tidak dikenal');
  end case;
  perform public.log_audit('CONTENT_' || upper(p_action), 'lessons', p_lesson::text, null, jsonb_build_object('note', p_note));
  return v_to;
end $$;

update public.policy_settings
   set description = 'Kelas dewasa kelompok mengikuti kebijakan sesama jenis Nahwa (§5.5, O8)'
 where key = 'assignment.same_gender_adult_group';
