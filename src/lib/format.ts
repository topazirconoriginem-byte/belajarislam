import { FAMILY_ENABLED } from "./features";

export const DEFAULT_TZ = "Asia/Jakarta";

/** FR-BKG-06: simpan UTC, tampilkan sesuai zona pengguna. */
export function fmtDateTime(iso: string | Date, tz = DEFAULT_TZ, opts: Intl.DateTimeFormatOptions = {}) {
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
    timeZone: tz, timeZoneName: "short", ...opts,
  }).format(new Date(iso));
}
export function fmtDate(iso: string | Date, tz = DEFAULT_TZ) {
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: tz }).format(new Date(iso));
}
export const idr = (n: number | string) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(n));

export const WEEKDAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

/** Usia dari "YYYY-MM" — konservatif: dianggap lahir di akhir bulan (selaras dengan age_years di DB). */
export function ageFromYm(ym: string | null): number | null {
  if (!ym) return null;
  const [y, m] = ym.slice(0, 7).split("-").map(Number);
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 <= m) age -= 1;
  return age;
}

export const STATUS_LABEL: Record<string, string> = {
  draft: "Draf", open: "Pendaftaran dibuka", confirmed: "Terkonfirmasi", running: "Berjalan", completed: "Selesai",
  not_met: "Kuota tidak terpenuhi", cancelled: "Dibatalkan", submitted: "Menunggu koreksi", needs_redo: "Perlu Ulang", accepted: "Diterima",
  scheduled: "Terjadwal", present: "Hadir", late: "Terlambat", excused: "Izin", absent: "Tidak Hadir",
  pending: "Menunggu pembayaran", paid: "Lunas", expired: "Kedaluwarsa", failed: "Gagal", refunded: "Direfund",
  partially_refunded: "Refund sebagian", booked: "Terjadwal", cancelled_by_learner: "Dibatalkan peserta",
  cancelled_late: "Batal mendadak (kredit hangus)", no_show_learner: "Peserta tidak hadir",
  cancelled_by_teacher: "Dibatalkan pengajar", no_show_teacher: "Pengajar tidak hadir", tech_issue: "Gangguan teknis",
  in_review: "Dalam review", approved: "Disetujui", published: "Terbit", archived: "Diarsipkan",
  assigned: "Ditugaskan", scored: "Dinilai", rejected: "Belum lulus", requested: "Diajukan", executed: "Dieksekusi",
  pending_guardian: "Menunggu persetujuan wali", active: "Aktif", teacher_review: "Review pengajar", disputed: "Dipertanyakan",
  in_progress: "Sedang dikerjakan", held: "Kursi ditahan", waitlisted: "Daftar tunggu", withdrawn: "Keluar", transferred: "Pindah",
};
export const label = (s: string | null | undefined) => (s ? STATUS_LABEL[s] ?? s : "-");

/** Segmen usia peserta (enum `segment`). */
export const SEGMENT_LABEL: Record<string, string> = { child: "Anak 3–6 th", minor: "Remaja 13–17", adult: "Dewasa" };
export const segmentLabel = (s: string | null | undefined) => (s ? SEGMENT_LABEL[s] ?? s : FAMILY_ENABLED ? "Semua usia" : SEGMENT_LABEL.adult);
/** Kelompok belajar kelas; null = campuran (laki-laki & perempuan sekelas). */
export const groupLabel = (g: string | null | undefined) => (g === "ikhwan" ? "Laki-laki" : g === "akhwat" ? "Perempuan" : "Campuran");
export const AUDIENCE_LABEL: Record<string, string> = { individual: "Privat 1-1", family: FAMILY_ENABLED ? "Keluarga / grup kecil" : "Grup kecil", corporate: "Instansi / perusahaan" };

/** Nama kurikulum: kurikulum standar memakai judul; kelas khusus berjenjang "Level N — judul". */
export function levelLabel(l: { number?: number | null; title?: string | null; track?: string | null } | null | undefined) {
  if (!l) return "-";
  return l.track === "standard" ? (l.title ?? "-") : `Level ${l.number ?? "?"}${l.title ? `: ${l.title}` : ""}`;
}

/** Waktu saat ini (server component: dirender per request). */
export const nowMs = () => Date.now();
