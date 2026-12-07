-- 0026 Rebrand: nama platform yang terlihat pengguna "Nahwa" → "ilmuone" (docs/DESIGN_SYSTEM_ilmuone.md).
-- Hanya teks brand milik platform. Data pengguna (nama profil, email, passcode meeting) tidak diubah.
-- Idempoten: replace() tidak berefek bila teks sudah diganti.

update public.policy_settings
   set description = replace(description, 'Nahwa', 'ilmuone')
 where description like '%Nahwa%';
