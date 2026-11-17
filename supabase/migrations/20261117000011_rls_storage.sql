-- =============================================================================
-- 0011 RLS (least privilege, §10), grant, storage privat, alur review konten (§13.2)
-- Prinsip: baca via RLS; tulis yang bermakna bisnis via RPC security definer.
-- =============================================================================

-- RLS aktif di semua tabel publik
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke insert, update, delete, truncate on public.%I from authenticated', t);
  end loop;
end $$;

-- Fungsi service-only / cron: tidak dapat dipanggil klien
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and (p.proname like 'svc\_%' or p.proname in (
              'fn_check_quota_deadlines', 'fn_release_expired_holds', 'fn_sla_sweep', 'fn_generate_sessions',
              'ledger_write', 'pick_credit_grant', 'handle_new_user', 'handle_user_email_change', 'next_certificate_number'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

-- Fungsi tidak lagi dapat dieksekusi via PUBLIC (default Postgres). Hanya peran login & service role,
-- kecuali svc_*/cron yang dicabut di atas. Anon hanya: verifikasi sertifikat, sisa kursi, dan helper RLS.
revoke execute on all functions in schema public from public, anon;
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and not (p.proname like 'svc\_%' or p.proname in (
              'fn_check_quota_deadlines', 'fn_release_expired_holds', 'fn_sla_sweep', 'fn_generate_sessions',
              'ledger_write', 'pick_credit_grant', 'handle_new_user', 'handle_user_email_change', 'next_certificate_number'))
  loop
    execute format('grant execute on function %s to authenticated, service_role', f.sig);
  end loop;
end $$;
grant execute on function public.rpc_verify_certificate(text) to anon;
grant execute on function public.has_role(public.app_role, uuid), public.has_any_role(public.app_role[], uuid),
  public.is_staff(uuid), public.is_ops(uuid), public.account_active(uuid), public.is_guardian_of(uuid, uuid),
  public.is_class_member(uuid, uuid), public.is_class_teacher(uuid, uuid), public.supervises_teacher(uuid, uuid),
  public.supervises_class(uuid, uuid), public.teaches_learner(uuid, uuid), public.supervises_learner(uuid, uuid),
  public.can_act_for(uuid, uuid), public.can_access_submission(uuid, uuid) to anon;
alter default privileges in schema public revoke execute on functions from public, anon;

-- ---------------------------------------------------------------------------
-- Identitas
-- ---------------------------------------------------------------------------
create policy profiles_read on public.profiles for select to authenticated using (
  id = auth.uid()
  or public.is_guardian_of(id)
  or public.teaches_learner(id)
  or public.supervises_learner(id)
  or public.is_ops()
  or public.has_any_role(array['finance', 'privacy_admin']::public.app_role[])
  or exists (select 1 from public.teacher_profiles t where t.user_id = profiles.id and t.status = 'active')
);
grant update (full_name, timezone) on public.profiles to authenticated;
create policy profiles_update_self on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy roles_read on public.user_roles for select to authenticated using (user_id = auth.uid() or public.is_ops());
grant insert, delete on public.user_roles to authenticated;
create policy roles_admin_write on public.user_roles for insert to authenticated with check (public.has_role('super_admin') or (public.is_ops() and role not in ('super_admin', 'admin', 'privacy_admin', 'finance')));
create policy roles_admin_delete on public.user_roles for delete to authenticated using (public.has_role('super_admin'));

create policy policy_docs_read on public.policy_documents for select to authenticated using (published_at is not null or public.is_ops());
grant select on public.policy_documents to anon;
create policy policy_docs_anon on public.policy_documents for select to anon using (published_at is not null);

create policy consents_read on public.consent_records for select to authenticated using (
  subject_user_id = auth.uid() or granted_by_user_id = auth.uid() or public.is_guardian_of(subject_user_id) or public.has_role('privacy_admin'));

create policy guardian_links_read on public.guardian_links for select to authenticated using (
  guardian_user_id = auth.uid() or minor_user_id = auth.uid() or public.is_ops() or public.has_role('privacy_admin'));
create policy minor_invites_read on public.minor_invites for select to authenticated using (guardian_user_id = auth.uid());

create policy audit_read on public.audit_events for select to authenticated using (public.has_role('privacy_admin'));

create policy settings_read on public.policy_settings for select to authenticated using (true);
grant update (value, updated_by, updated_at) on public.policy_settings to authenticated;
create policy settings_admin on public.policy_settings for update to authenticated using (public.is_ops()) with check (public.is_ops());

-- ---------------------------------------------------------------------------
-- Kurikulum (konten terbit dapat dibaca semua pengguna masuk; katalog publik via anon)
-- ---------------------------------------------------------------------------
grant select on public.programs, public.levels, public.competencies, public.level_competencies to anon;
create policy programs_pub   on public.programs for select to anon, authenticated using (status = 'published' or public.is_staff());
create policy levels_pub     on public.levels   for select to anon, authenticated using (status = 'published' or public.is_staff());
create policy comps_read     on public.competencies for select to anon, authenticated using (true);
create policy lvlcomps_read  on public.level_competencies for select to anon, authenticated using (true);
create policy modules_read   on public.modules  for select to authenticated using (status = 'published' or public.is_staff());
create policy lessons_read   on public.lessons  for select to authenticated using (status = 'published' or public.is_staff());
create policy assets_read    on public.content_assets for select to authenticated using (true);
create policy qsrc_read      on public.quran_sources for select to authenticated using (true);
create policy qayah_read     on public.quran_ayahs for select to authenticated using (true);
create policy versions_read  on public.content_versions for select to authenticated using (public.is_staff());
create policy quizzes_read   on public.quizzes for select to authenticated using (true);
-- Kunci jawaban tidak pernah ke klien
revoke select on public.quiz_questions from authenticated;
grant select (id, quiz_id, kind, prompt, prompt_ar, options, sort_order) on public.quiz_questions to authenticated;
create policy qq_read on public.quiz_questions for select to authenticated using (true);

-- Penulisan kurikulum oleh admin & tim kurikulum (status dikendalikan RPC review)
do $$
declare t text;
begin
  foreach t in array array['programs', 'levels', 'modules', 'lessons', 'content_assets', 'quizzes', 'quiz_questions',
                           'level_competencies', 'placement_passages', 'quran_sources', 'quran_ayahs', 'holidays'] loop
    execute format('grant insert, update, delete on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.has_any_role(array[''admin'',''content_reviewer'']::public.app_role[])) with check (public.has_any_role(array[''admin'',''content_reviewer'']::public.app_role[]))', t || '_author', t);
  end loop;
end $$;
-- Penulis membaca kunci jawaban lewat fungsi khusus (hak kolom `answer` tidak diberikan ke klien)
create or replace function public.rpc_quiz_answers(p_quiz uuid)
returns table (id uuid, answer jsonb, explanation text) language sql stable security definer set search_path = public as $$
  select q.id, q.answer, q.explanation from public.quiz_questions q
   where q.quiz_id = p_quiz and public.has_any_role(array['admin', 'content_reviewer', 'teacher', 'musyrif']::public.app_role[])
$$;

create policy holidays_read on public.holidays for select to authenticated using (true);
create policy passages_read on public.placement_passages for select to authenticated using (true);

-- Lesson tidak boleh di-set approved/published langsung: hanya lewat rpc_review_lesson
create or replace function public.guard_lesson_status()
returns trigger language plpgsql as $$
begin
  if current_setting('nhw.lesson_review', true) is distinct from 'on'
     and new.status in ('approved', 'published')
     and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    raise exception 'NHW_REVIEW_REQUIRED: Materi hanya dapat disetujui/diterbitkan melalui alur review' using errcode = 'P0001';
  end if;
  -- Materi terbit yang diubah isinya → versi baru, kembali ke draft (§13.2)
  if tg_op = 'UPDATE' and old.status = 'published' and new.status = 'published'
     and (new.body_md is distinct from old.body_md or new.asset_id is distinct from old.asset_id or new.quran_range is distinct from old.quran_range)
     and current_setting('nhw.lesson_review', true) is distinct from 'on' then
    raise exception 'NHW_REVIEW_REQUIRED: Ubah materi terbit dengan membuat revisi (draft)' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger lessons_status_guard before insert or update on public.lessons for each row execute function public.guard_lesson_status();

-- Draft → In Review → (musyrif) → (Dewan Pembina) Approved → Published → Archived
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
        perform public.nhw_raise('FORBIDDEN', 'Butuh review musyrif lalu Dewan Pembina');
      end if;
      if v_l.musyrif_reviewed_by = auth.uid() then perform public.nhw_raise('FORBIDDEN', 'Reviewer Dewan harus berbeda dari musyrif'); end if;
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

-- ---------------------------------------------------------------------------
-- Pengajar, kelas, sesi
-- ---------------------------------------------------------------------------
create policy tp_read on public.teacher_profiles for select to authenticated using (
  (status = 'active' and profile_verified_at is not null) or user_id = auth.uid() or public.is_ops() or public.supervises_teacher(user_id) or public.has_role('finance'));
grant select (user_id, display_name, bio, method_sanad, photo_path, levels_taught) on public.teacher_profiles to anon;
create policy tp_read_anon on public.teacher_profiles for select to anon using (status = 'active' and profile_verified_at is not null);
grant update (display_name, bio, method_sanad, photo_path) on public.teacher_profiles to authenticated;
create policy tp_self_update on public.teacher_profiles for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant insert, update on public.teacher_profiles to authenticated;
create policy tp_admin on public.teacher_profiles for all to authenticated using (public.is_ops()) with check (public.is_ops());

create policy tcert_read on public.teacher_certifications for select to anon, authenticated using (verified_at is not null or teacher_id = auth.uid() or public.is_ops());
grant select on public.teacher_certifications to anon;
create policy tagr_read on public.teacher_agreements for select to authenticated using (teacher_id = auth.uid() or public.is_ops());
grant insert on public.teacher_agreements to authenticated;
create policy tagr_sign on public.teacher_agreements for insert to authenticated with check (teacher_id = auth.uid());

create policy avail_read on public.teacher_availability for select to authenticated using (true);
grant insert, update, delete on public.teacher_availability, public.teacher_time_off to authenticated;
create policy avail_own on public.teacher_availability for all to authenticated using (teacher_id = auth.uid() or public.is_ops()) with check (teacher_id = auth.uid() or public.is_ops());
create policy timeoff_own on public.teacher_time_off for all to authenticated using (teacher_id = auth.uid() or public.is_ops()) with check (teacher_id = auth.uid() or public.is_ops());

-- Katalog: kelas kelompok yang terbuka terlihat publik (tanpa link & tanpa data peserta — FR-PUB-04)
grant select on public.classes to anon;
create policy classes_catalog on public.classes for select to anon, authenticated using (
  (format = 'group' and status in ('open', 'confirmed', 'running'))
  or (auth.uid() is not null and (public.is_class_member(id) or teacher_id = auth.uid() or public.is_class_teacher(id)
      or public.supervises_class(id) or public.is_ops()
      or exists (select 1 from public.class_members m where m.class_id = classes.id and public.is_guardian_of(m.user_id))))
);
grant insert, update on public.classes to authenticated;
create policy classes_admin_ins on public.classes for insert to authenticated with check (public.is_ops());
create policy classes_admin_upd on public.classes for update to authenticated using (public.is_ops()) with check (public.is_ops());

-- Sisa kursi publik tanpa membuka data anggota
create or replace function public.class_seats_left(p_class uuid)
returns int language sql stable security definer set search_path = public as $$
  select c.capacity - (select count(*) from public.class_members m where m.class_id = c.id
                        and (m.status = 'active' or (m.status = 'held' and m.hold_expires_at > now())))::int
    from public.classes c where c.id = p_class
$$;
grant execute on function public.class_seats_left(uuid) to anon;

create policy members_read on public.class_members for select to authenticated using (
  user_id = auth.uid() or public.is_guardian_of(user_id) or public.is_class_teacher(class_id) or public.supervises_class(class_id) or public.is_ops());
-- Teman sekelas: hanya nama depan (§11.2) via fungsi
create or replace function public.rpc_classmates(p_class uuid)
returns table (first_name text) language sql stable security definer set search_path = public as $$
  select split_part(p.full_name, ' ', 1) from public.class_members m join public.profiles p on p.id = m.user_id
   where m.class_id = p_class and m.status = 'active' and public.is_class_member(p_class)
$$;

create policy waitlist_read on public.waitlist_entries for select to authenticated using (user_id = auth.uid() or public.is_ops());
grant insert, delete on public.waitlist_entries to authenticated;
create policy waitlist_join on public.waitlist_entries for insert to authenticated with check (public.can_act_for(user_id));
create policy waitlist_leave on public.waitlist_entries for delete to authenticated using (public.can_act_for(user_id) or public.is_ops());

create policy sessions_read on public.sessions for select to authenticated using (
  teacher_id = auth.uid() or public.is_class_member(class_id) or public.is_class_teacher(class_id) or public.supervises_class(class_id) or public.is_ops()
  or exists (select 1 from public.class_members m where m.class_id = sessions.class_id and public.is_guardian_of(m.user_id)));
grant update (topic) on public.sessions to authenticated;
create policy sessions_teacher_topic on public.sessions for update to authenticated using (teacher_id = auth.uid() or public.is_ops());
-- session_meeting_links: TIDAK ADA policy select → hanya via rpc_get_join_url (tercatat)

create policy attendance_read on public.attendance for select to authenticated using (
  user_id = auth.uid() or public.is_guardian_of(user_id)
  or exists (select 1 from public.sessions s where s.id = attendance.session_id and (s.teacher_id = auth.uid() or public.is_class_teacher(s.class_id) or public.supervises_class(s.class_id)))
  or public.is_ops());

-- ---------------------------------------------------------------------------
-- Commerce
-- ---------------------------------------------------------------------------
grant select on public.products to anon;
create policy products_read on public.products for select to anon, authenticated using (active or public.is_ops() or public.has_role('finance'));
grant insert, update on public.products, public.promo_codes to authenticated;
create policy products_admin on public.products for all to authenticated using (public.is_ops()) with check (public.is_ops());
create policy promo_admin on public.promo_codes for all to authenticated using (public.is_ops() or public.has_role('finance')) with check (public.is_ops() or public.has_role('finance'));

create policy orders_read on public.orders for select to authenticated using (
  buyer_id = auth.uid() or beneficiary_id = auth.uid() or public.is_guardian_of(beneficiary_id) or public.is_ops() or public.has_role('finance'));
create policy order_items_read on public.order_items for select to authenticated using (
  exists (select 1 from public.orders o where o.id = order_items.order_id));
create policy payments_read on public.payments for select to authenticated using (
  exists (select 1 from public.orders o where o.id = payments.order_id));
create policy ledger_read on public.credit_ledger for select to authenticated using (
  user_id = auth.uid() or public.is_guardian_of(user_id) or public.is_ops() or public.has_role('finance'));
create policy bookings_read on public.bookings for select to authenticated using (
  learner_id = auth.uid() or teacher_id = auth.uid() or public.is_guardian_of(learner_id) or public.is_ops() or public.supervises_teacher(teacher_id));
create policy refunds_read on public.refunds for select to authenticated using (public.has_any_role(array['admin', 'finance']::public.app_role[]));
create policy scholarship_read on public.scholarship_grants for select to authenticated using (user_id = auth.uid() or public.is_ops() or public.has_role('finance'));
create policy webhook_none on public.webhook_events for select to authenticated using (public.has_role('finance'));

create policy honor_schemes_read on public.honor_schemes for select to authenticated using (teacher_id = auth.uid() or public.has_any_role(array['finance', 'admin']::public.app_role[]));
grant insert, update on public.honor_schemes to authenticated;
create policy honor_schemes_fin on public.honor_schemes for all to authenticated using (public.has_role('finance')) with check (public.has_role('finance'));
create policy honor_st_read on public.honor_statements for select to authenticated using (teacher_id = auth.uid() or public.has_any_role(array['finance', 'admin']::public.app_role[]));
create policy honor_lines_read on public.honor_lines for select to authenticated using (
  exists (select 1 from public.honor_statements s where s.id = honor_lines.statement_id));
create policy honor_adj_read on public.honor_adjustments for select to authenticated using (
  exists (select 1 from public.honor_statements s where s.id = honor_adjustments.statement_id));

-- ---------------------------------------------------------------------------
-- Belajar & penilaian
-- ---------------------------------------------------------------------------
create policy events_read on public.learning_events for select to authenticated using (user_id = auth.uid());
create policy lp_read on public.lesson_progress for select to authenticated using (
  user_id = auth.uid() or public.is_guardian_of(user_id) or public.teaches_learner(user_id) or public.is_ops());
create policy qa_attempts_read on public.quiz_attempts for select to authenticated using (user_id = auth.uid() or public.teaches_learner(user_id));

create policy pt_read on public.placement_tests for select to authenticated using (
  user_id = auth.uid() or public.is_guardian_of(user_id) or public.has_any_role(array['teacher', 'musyrif', 'admin']::public.app_role[]));
create policy pr_read on public.placement_recordings for select to authenticated using (
  exists (select 1 from public.placement_tests t where t.id = placement_recordings.test_id
           and (t.user_id = auth.uid() or public.has_any_role(array['teacher', 'musyrif']::public.app_role[]))));
create policy pres_read on public.placement_results for select to authenticated using (
  exists (select 1 from public.placement_tests t where t.id = placement_results.test_id));

create policy asg_read on public.assignments for select to authenticated using (
  public.is_class_member(class_id) or public.is_class_teacher(class_id) or public.supervises_class(class_id) or public.is_ops()
  or exists (select 1 from public.class_members m where m.class_id = assignments.class_id and public.is_guardian_of(m.user_id)));

-- Metadata setoran: wali melihat status (FR-GRD-02); berkas audio dibatasi terpisah (can_access_submission)
create policy subs_read on public.recitation_submissions for select to authenticated using (
  user_id = auth.uid() or public.is_guardian_of(user_id) or public.is_class_teacher(class_id) or public.supervises_class(class_id));
grant update (keep_as_portfolio) on public.recitation_submissions to authenticated;
create policy subs_portfolio on public.recitation_submissions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy reviews_read on public.recitation_reviews for select to authenticated using (public.can_access_submission(submission_id)
  or exists (select 1 from public.recitation_submissions s where s.id = recitation_reviews.submission_id and public.is_guardian_of(s.user_id)));
create policy annotations_read on public.review_annotations for select to authenticated using (
  exists (select 1 from public.recitation_reviews r where r.id = review_annotations.review_id and public.can_access_submission(r.submission_id)));
create policy scores_read on public.rubric_scores for select to authenticated using (
  learner_id = auth.uid() or public.is_guardian_of(learner_id) or public.teaches_learner(learner_id) or public.supervises_learner(learner_id) or public.is_ops());

create policy exams_read on public.level_exams for select to authenticated using (
  learner_id = auth.uid() or public.is_guardian_of(learner_id) or public.is_class_teacher(class_id) or public.supervises_class(class_id) or public.is_ops());
create policy results_read on public.level_results for select to authenticated using (
  learner_id = auth.uid() or public.is_guardian_of(learner_id) or public.is_class_teacher(class_id) or public.supervises_class(class_id) or public.is_ops());
create policy certs_read on public.certificates for select to authenticated using (
  learner_id = auth.uid() or public.is_guardian_of(learner_id) or public.is_ops());

-- Catatan pengajar: milik pengajar; musyrif; wali hanya yang dibagikan (§10)
create policy tnotes_read on public.teacher_notes for select to authenticated using (
  teacher_id = auth.uid() or public.supervises_learner(learner_id) or (shared_with_guardian and public.is_guardian_of(learner_id)));
grant insert, update, delete on public.teacher_notes to authenticated;
create policy tnotes_write on public.teacher_notes for insert to authenticated with check (teacher_id = auth.uid() and public.teaches_learner(learner_id));
create policy tnotes_upd on public.teacher_notes for update to authenticated using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());
create policy tnotes_del on public.teacher_notes for delete to authenticated using (teacher_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Komunikasi, mutu, safeguarding, privasi
-- ---------------------------------------------------------------------------
create policy ann_read on public.announcements for select to authenticated using (
  class_id is null or public.is_class_member(class_id) or public.is_class_teacher(class_id) or public.is_ops()
  or exists (select 1 from public.class_members m where m.class_id = announcements.class_id and public.is_guardian_of(m.user_id)));
grant insert on public.announcements to authenticated;
create policy ann_write on public.announcements for insert to authenticated with check (
  author_id = auth.uid() and ((class_id is not null and public.is_class_teacher(class_id)) or public.is_ops()));

create policy threads_read on public.message_threads for select to authenticated using (
  learner_id = auth.uid() or teacher_id = auth.uid() or public.has_role('privacy_admin'));
create policy messages_read on public.messages for select to authenticated using (
  exists (select 1 from public.message_threads t where t.id = messages.thread_id));

create policy np_read on public.notification_preferences for select to authenticated using (user_id = auth.uid());
grant update (email_enabled, whatsapp_enabled) on public.notification_preferences to authenticated;
create policy np_update on public.notification_preferences for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notif_read on public.notifications for select to authenticated using (user_id = auth.uid() and channel = 'in_app');
grant update (read_at) on public.notifications to authenticated;
create policy notif_mark on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy qa_read on public.qa_reviews for select to authenticated using (musyrif_id = auth.uid() or teacher_id = auth.uid() or public.is_ops());
grant insert on public.qa_reviews to authenticated;
create policy qa_write on public.qa_reviews for insert to authenticated with check (musyrif_id = auth.uid() and public.supervises_teacher(teacher_id));
create policy surveys_read on public.satisfaction_surveys for select to authenticated using (user_id = auth.uid() or public.supervises_teacher(teacher_id) or public.is_ops());
grant insert on public.satisfaction_surveys to authenticated;
create policy surveys_write on public.satisfaction_surveys for insert to authenticated with check (user_id = auth.uid() and public.is_class_member(class_id));

-- Safeguarding: dibuat peserta/wali/pengajar; hanya terlihat petugas yang ditugaskan (AC)
create policy sg_read on public.safeguarding_reports for select to authenticated using (
  reporter_id = auth.uid() or assigned_to = auth.uid() or public.has_any_role(array['privacy_admin', 'super_admin']::public.app_role[]));
grant insert on public.safeguarding_reports to authenticated;
create policy sg_create on public.safeguarding_reports for insert to authenticated with check (reporter_id = auth.uid() and status = 'baru' and assigned_to is null);
grant update (status, assigned_to, resolution, updated_at) on public.safeguarding_reports to authenticated;
create policy sg_handle on public.safeguarding_reports for update to authenticated using (
  assigned_to = auth.uid() or public.has_any_role(array['privacy_admin', 'super_admin']::public.app_role[]));

create policy dr_read on public.data_requests for select to authenticated using (
  user_id = auth.uid() or requested_by = auth.uid() or public.has_role('privacy_admin'));
grant insert on public.data_requests to authenticated;
create policy dr_create on public.data_requests for insert to authenticated with check (
  requested_by = auth.uid() and (user_id = auth.uid() or public.is_guardian_of(user_id)) and status = 'diterima');
grant update (status, handled_by, resolution, closed_at) on public.data_requests to authenticated;
create policy dr_handle on public.data_requests for update to authenticated using (public.has_role('privacy_admin'));
create policy retention_read on public.retention_runs for select to authenticated using (public.has_role('privacy_admin'));

-- ---------------------------------------------------------------------------
-- Storage privat (signed URL berumur pendek dibuat server setelah cek otorisasi)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('recitations',  'recitations',  false, 20971520, array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/aac', 'audio/mpeg']),
  ('review-audio', 'review-audio', false, 10485760, array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/aac', 'audio/mpeg']),
  ('content',      'content',      false, 209715200, null),
  ('public-media', 'public-media', true,  5242880,  array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Setoran & tes penempatan: unggah hanya ke folder sendiri, akun aktif (AC remaja tanpa persetujuan wali)
create policy rec_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'recitations' and (storage.foldername(name))[1] = auth.uid()::text and public.account_active());
create policy rec_update on storage.objects for update to authenticated using (
  bucket_id = 'recitations' and (storage.foldername(name))[1] = auth.uid()::text and public.account_active());
create policy rec_read_own on storage.objects for select to authenticated using (
  bucket_id = 'recitations' and (storage.foldername(name))[1] = auth.uid()::text);
create policy review_audio_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'review-audio' and (storage.foldername(name))[1] = auth.uid()::text and public.has_any_role(array['teacher', 'musyrif']::public.app_role[]));
create policy review_audio_read_own on storage.objects for select to authenticated using (
  bucket_id = 'review-audio' and (storage.foldername(name))[1] = auth.uid()::text);
create policy content_admin on storage.objects for all to authenticated using (
  bucket_id in ('content', 'public-media') and public.has_any_role(array['admin', 'content_reviewer']::public.app_role[]))
  with check (bucket_id in ('content', 'public-media') and public.has_any_role(array['admin', 'content_reviewer']::public.app_role[]));
