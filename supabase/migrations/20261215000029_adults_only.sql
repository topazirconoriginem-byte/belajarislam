-- =============================================================================
-- 0029 MVP dewasa 18+: fitur anak, remaja, dan wali dinonaktifkan (tidak dihapus)
--  feature.family = false → pendaftaran & onboarding hanya 18+, tidak ada akun wali, profil anak,
--  undangan remaja, atau ringkasan mingguan orang tua baru. Data yang sudah ada tidak diubah.
--  Pasangan di aplikasi: env NEXT_PUBLIC_FAMILY_ENABLED (src/lib/features.ts).
-- =============================================================================
insert into public.policy_settings (key, value, description) values
  ('feature.family', 'false', 'Layanan anak, remaja & wali. Nonaktif = hanya peserta 18 tahun ke atas. Tampilannya juga perlu NEXT_PUBLIC_FAMILY_ENABLED=true')
on conflict (key) do nothing;

create or replace function public.fn_require_family()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.feature_on('feature.family') then
    perform public.nhw_raise('ADULT_ONLY', 'ilmuone saat ini untuk peserta usia 18 tahun ke atas');
  end if;
end $$;
revoke execute on function public.fn_require_family() from public, anon, authenticated;

do $$
declare d text; n text; r record;
begin
  for r in select * from (values
    ('public.handle_new_user()',
     E'  if v_flow = ''child'' then',
     E'  if v_flow in (''child'', ''guardian'', ''minor_invite'') then perform public.fn_require_family(); end if;\n  if v_flow = ''child'' then'),
    ('public.handle_new_user()',
     E'  if char_length(v_name) < 2 then',
     E'  if v_age is not null and v_age < 18 then perform public.fn_require_family(); end if;\n  if char_length(v_name) < 2 then'),
    ('public.rpc_complete_onboarding(text,text,public.learning_group,text,text,boolean)',
     E'  v_age := public.age_years(v_birth);\n',
     E'  v_age := public.age_years(v_birth);\n  if v_age < 18 or coalesce(p_as_guardian, false) then perform public.fn_require_family(); end if;\n'),
    ('public.rpc_guardian_add_child(text,text,public.learning_group)',
     E'\nbegin\n', E'\nbegin\n  perform public.fn_require_family();\n'),
    ('public.rpc_guardian_create_minor_invite(text,text,public.learning_group,text,text)',
     E'\nbegin\n', E'\nbegin\n  perform public.fn_require_family();\n'),
    ('public.svc_enqueue_guardian_weekly(boolean)',
     E'\nbegin\n', E'\nbegin\n  if not public.feature_on(''feature.family'') then return 0; end if;\n')
  ) as x(fn, old, new) loop
    d := replace(pg_get_functiondef(r.fn::regprocedure), E'\r\n', E'\n');
    n := replace(d, r.old, r.new);
    if n = d then raise exception 'patch % gagal', r.fn; end if;
    execute n;
  end loop;
end $$;

-- Teks katalog yang terlihat publik (hanya bila belum disunting admin)
update public.programs set summary = 'Belajar membaca Al-Qur''an dengan benar: dari mengenal huruf hingga tajwid.'
 where slug = 'tahsin' and summary = 'Belajar membaca Al-Qur''an dengan benar: dari mengenal huruf hingga tajwid, untuk anak & dewasa.';
update public.programs set summary = 'Akidah, ibadah, akhlak, muamalah, hafalan, dan doa harian.'
 where slug = 'pai' and summary = 'Akidah, ibadah, akhlak, doa harian, dan kisah teladan — disesuaikan usia anak & dewasa.';
update public.syllabus_topics set summary = 'Dasar-dasar iman, ibadah, muamalah, dan adab.'
 where code = 'pai' and summary = 'Dasar-dasar iman, ibadah, dan adab — disesuaikan dengan usia.';
update public.syllabus_topics set summary = 'Aturan Islam dalam urusan harta sehari-hari.'
 where code = 'pai.fiqh.muamalah' and summary = 'Aturan Islam dalam urusan harta sehari-hari (kelas dewasa).';
update public.products set description = 'Hingga 4 orang dewasa belajar bersama dalam satu sesi.'
 where name = 'Privat Keluarga · 8 sesi' and description = 'Hingga 4 anggota keluarga belajar bersama dalam satu sesi.';
