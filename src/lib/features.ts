/**
 * Saklar fitur tingkat aplikasi (aman dipakai di server maupun client).
 *
 * MVP: peserta dewasa saja (18 tahun ke atas, ditegakkan saat daftar). Semua copy & fungsi anak, remaja, dan wali disembunyikan, bukan dihapus.
 * Untuk menyalakan lagi, KEDUANYA harus aktif:
 *  1. env `NEXT_PUBLIC_FAMILY_ENABLED=true` (tampilan; perlu build ulang), dan
 *  2. `policy_settings.feature.family = true` (penegakan usia & pendaftaran di database, migrasi 0029).
 */
export const FAMILY_ENABLED = process.env.NEXT_PUBLIC_FAMILY_ENABLED === "true";

/**
 * Pelacak hafalan per surat/doa. MVP: disembunyikan; target hafalan silabus dinilai di Uji capaian.
 * Menyalakan lagi: env `NEXT_PUBLIC_MEMORIZATION_ENABLED=true` + `policy_settings.feature.memorization = true` (0031).
 */
export const MEMORIZATION_ENABLED = process.env.NEXT_PUBLIC_MEMORIZATION_ENABLED === "true";
/**
 * Privat untuk lebih dari satu orang (keluarga, instansi, kode gabung). MVP: hanya privat 1-1 per kelas silabus.
 * Menyalakan lagi: env `NEXT_PUBLIC_PRIVATE_GROUP_ENABLED=true` + `policy_settings.feature.private_group = true` (0031).
 */
export const PRIVATE_GROUP_ENABLED = process.env.NEXT_PUBLIC_PRIVATE_GROUP_ENABLED === "true";

/**
 * Saldo kredit & booking mandiri privat. MVP: nonaktif; admin menjadwalkan privat setelah pembayaran dikonfirmasi.
 * Menyalakan lagi: env `NEXT_PUBLIC_PRIVATE_CREDITS_ENABLED=true` + `policy_settings.feature.private_credits = true` (0031).
 */
export const PRIVATE_CREDITS_ENABLED = process.env.NEXT_PUBLIC_PRIVATE_CREDITS_ENABLED === "true";

/** Segmen usia yang sedang dilayani. */
export const SEGMENTS: readonly ("child" | "minor" | "adult")[] = FAMILY_ENABLED ? ["child", "minor", "adult"] : ["adult"];
export const segmentOn = (s: string | null | undefined) => !s || (SEGMENTS as readonly string[]).includes(s);
/** Usia minimum untuk membuat akun sendiri. */
export const MIN_SIGNUP_AGE = FAMILY_ENABLED ? 13 : 18;
