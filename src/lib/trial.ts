import type { SupabaseClient } from "@supabase/supabase-js";

/** Trial kelas 1-on-1 (0036): langkah pertama peserta baru. Aturan & status ditegakkan di database. */
export type TrialOffer = { price_idr: number; minutes: number; credit_days: number };
/** Potongan trial yang masih berlaku (0038); `pending_order` = sedang dipakai pesanan yang belum dibayar. */
export type TrialCredit = { amount_idr: number; expires_at: string; pending_order: string | null };
export type TrialStatus = "pending_payment" | "scheduled" | "completed" | "no_show" | "cancelled" | "expired";

export const TRIAL_STATUSES = ["pending_payment", "scheduled", "completed", "no_show", "cancelled", "expired"] as const;
export const TRIAL_LABEL: Record<TrialStatus, string> = {
  pending_payment: "Menunggu pembayaran", scheduled: "Terjadwal", completed: "Selesai", no_show: "Tidak hadir", cancelled: "Dibatalkan", expired: "Batas bayar lewat",
};
export const TRIAL_TONE = { pending_payment: "warn", scheduled: "brand", completed: "ok", no_show: "danger", cancelled: "neutral", expired: "neutral" } as const;

/** Kondisi peserta, dibaca pengajar sebelum trial. */
export const TRIAL_START: Record<string, { q: string; options: { v: string; label: string }[] }> = {
  tahsin: {
    q: "Bagaimana bacaan Al-Qur'anmu sekarang?",
    options: [
      { v: "nol", label: "Belum kenal huruf hijaiyah" }, { v: "terbata", label: "Kenal huruf, masih terbata-bata" },
      { v: "tajwid", label: "Bisa membaca, tajwid belum rapi" }, { v: "lancar", label: "Lancar, ingin mendalami" },
    ],
  },
  pai: {
    q: "Dari mana kamu ingin mulai?",
    options: [
      { v: "dasar", label: "Dari dasar: rukun iman dan bersuci" }, { v: "ibadah", label: "Ingin merapikan shalat dan ibadah" },
      { v: "muamalah", label: "Akhlak, jual beli, dan urusan harta" }, { v: "lanjut", label: "Sudah paham dasar, ingin mendalami" },
    ],
  },
};
export const startLabel = (v: unknown) => Object.values(TRIAL_START).flatMap((p) => p.options).find((o) => o.v === v)?.label ?? null;

/** Harga & durasi trial; `null` bila trial sedang ditutup atau data tidak terjangkau. */
export async function getTrialOffer(sb: SupabaseClient): Promise<TrialOffer | null> {
  const { data } = await sb.rpc("rpc_trial_offer");
  const o = (data as TrialOffer[] | null)?.[0];
  return o ? { price_idr: Number(o.price_idr), minutes: o.minutes, credit_days: o.credit_days ?? 0 } : null;
}

/** Potongan trial milik pengguna yang login; `null` bila tidak ada. */
export async function getTrialCredit(sb: SupabaseClient): Promise<TrialCredit | null> {
  const { data } = await sb.rpc("rpc_trial_credit");
  const c = (data as TrialCredit[] | null)?.[0];
  return c ? { ...c, amount_idr: Number(c.amount_idr) } : null;
}
