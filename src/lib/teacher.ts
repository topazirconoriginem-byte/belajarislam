/** Label jenis kredensial pengajar (bahasa awam + istilah). */
export const CRED_KIND: Record<string, { label: string; hint: string }> = {
  sanad: { label: "Sanad bacaan", hint: "Rantai guru bacaan Al-Qur'an yang bersambung" },
  ijazah: { label: "Ijazah Al-Qur'an", hint: "Izin mengajarkan bacaan dari guru bersanad" },
  syahadah: { label: "Sertifikat kelulusan", hint: "Sertifikat kelulusan program tahsin/tajwid dari tempat belajar sebelumnya" },
  education: { label: "Pendidikan formal", hint: "Gelar atau ijazah sekolah/kampus" },
  training: { label: "Pelatihan", hint: "Pelatihan metode mengajar, safeguarding, dsb." },
  award: { label: "Penghargaan", hint: "Prestasi lomba atau penghargaan lain" },
  other: { label: "Lainnya", hint: "Dokumen pendukung lain" },
};

/** URL publik foto pengajar (bucket public-media). */
export function teacherPhotoUrl(path: string | null | undefined) {
  if (!path) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/public-media/${path}`;
}

export const initialOf = (name: string) => name.replace(/^(Ustadzah|Ustadz|Ust\.)\s+/i, "").charAt(0).toUpperCase();
