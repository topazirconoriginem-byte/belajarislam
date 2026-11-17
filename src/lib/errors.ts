/** Ubah error Postgres/RPC ("NHW_KODE: pesan") menjadi pesan ramah berbahasa Indonesia. */
export function friendlyError(e: unknown): string {
  const msg = typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : String(e);
  const m = msg.match(/NHW_[A-Z0-9_]+:\s*(.*)$/);
  if (m) return m[1];
  if (/teacher_no_overlap/.test(msg)) return "Jadwal pengajar bertumpuk dengan sesi lain";
  if (/capacity_rules/.test(msg)) return "Kapasitas kelas tidak valid (maksimum 10)";
  if (/row-level security|permission denied/i.test(msg)) return "Anda tidak berwenang melakukan tindakan ini";
  if (/duplicate key/.test(msg)) return "Data sudah ada";
  console.error("[unexpected]", msg);
  return "Terjadi kesalahan. Silakan coba lagi.";
}

export type ActionState = { ok?: boolean; error?: string; message?: string } | undefined;
