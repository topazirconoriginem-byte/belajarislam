-- =============================================================================
-- 0037 Kelas kelompok dewasa boleh campuran (keputusan 2 Jan 2027): learning_group null = ikhwan & akhwat sekelas.
--  Yang tidak berubah: kelas remaja tetap wajib memilih kelompok; privat & trial tetap mengikuti
--  `assignment.same_gender_private`; kelas yang memilih ikhwan/akhwat tetap hanya untuk kelompok itu.
--  Pengajar kelas campuran boleh siapa saja (check_teacher_assignment melewati aturan sesama jenis bila null, 0018).
-- =============================================================================
alter table public.classes drop constraint classes_mixed_group;
alter table public.classes add constraint classes_mixed_group check (
  learning_group is not null or segment in ('child', 'adult') or format = 'private'
);

update public.policy_settings set description = 'Kelas kelompok dewasa khusus ikhwan/akhwat: pengajar sesama jenis. Tidak berlaku untuk kelas campuran'
 where key = 'assignment.same_gender_adult_group';
