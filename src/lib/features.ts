/**
 * Saklar fitur tingkat aplikasi (aman dipakai di server maupun client).
 *
 * MVP: peserta dewasa 18+ saja. Semua copy & fungsi anak, remaja, dan wali disembunyikan, bukan dihapus.
 * Untuk menyalakan lagi, KEDUANYA harus aktif:
 *  1. env `NEXT_PUBLIC_FAMILY_ENABLED=true` (tampilan; perlu build ulang), dan
 *  2. `policy_settings.feature.family = true` (penegakan usia & pendaftaran di database, migrasi 0029).
 */
export const FAMILY_ENABLED = process.env.NEXT_PUBLIC_FAMILY_ENABLED === "true";

/** Segmen usia yang sedang dilayani. */
export const SEGMENTS: readonly ("child" | "minor" | "adult")[] = FAMILY_ENABLED ? ["child", "minor", "adult"] : ["adult"];
export const segmentOn = (s: string | null | undefined) => !s || (SEGMENTS as readonly string[]).includes(s);
/** Usia minimum untuk membuat akun sendiri. */
export const MIN_SIGNUP_AGE = FAMILY_ENABLED ? 13 : 18;
