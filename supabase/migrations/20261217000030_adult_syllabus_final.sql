-- =============================================================================
-- 0030 Silabus dewasa final (docs/SILABUS_Dewasa.md): tiap tingkat dipecah menjadi dua kelas.
--  Level baru Tahsin 21–26 & Agama Islam 21–26 beserta rencana sesinya ada di supabase/seed.sql.
--  Jalankan migrasi ini sebelum seed.
-- =============================================================================

-- Nomor level sampai 50 (sama dengan batas di form admin)
alter table public.levels drop constraint if exists levels_number_check;
alter table public.levels add constraint levels_number_check check (number between 0 and 50);

-- Kelas kelompok 4–10 peserta (hanya bila admin belum mengubahnya)
update public.policy_settings set value = '4' where key = 'group_class.min_quota' and value = '5'::jsonb;

-- Topik baru: gharib & musykilat
insert into public.syllabus_topics (parent_id, code, title, node_type, segments, sort_order)
select p.id, x.parent || '.' || x.slug, x.title, 'topic', '{minor,adult}', x.ord
  from (values
    ('tahsin.tajwid', 'gharib', 'Bacaan gharib', 9),
    ('tahsin.tajwid', 'musykilat', 'Musykilat (lafal rawan keliru)', 10)
  ) as x(parent, slug, title, ord)
  join public.syllabus_topics p on p.code = x.parent
on conflict (code) do nothing;

insert into public.competencies (code, name, domain, sort_order, description, descriptors, parent_id)
select 'tj_gharib', 'Tajwid · Gharib & musykilat', 'tilawah', 47,
       'Bacaan khusus dalam mushaf dan lafal yang rawan salah baca.', c.descriptors, c.parent_id
  from public.competencies c where c.code = 'tj_ra_lam'
on conflict (code) do nothing;
