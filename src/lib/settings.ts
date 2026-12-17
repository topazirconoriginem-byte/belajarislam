import type { SupabaseClient } from "@supabase/supabase-js";

/** Baca daftar angka dari policy_settings (mis. pilihan durasi sesi), dengan fallback aman. */
export async function settingNumbers(sb: SupabaseClient, key: string, fallback: number[]): Promise<number[]> {
  const { data } = await sb.from("policy_settings").select("value").eq("key", key).maybeSingle();
  const v = data?.value;
  return Array.isArray(v) && v.every((n) => typeof n === "number") && v.length ? (v as number[]) : fallback;
}

/** Penjelasan bahasa awam per kompetensi rubrik (competencies.description), keyed by id. */
export async function competencyDescriptions(sb: SupabaseClient): Promise<Record<string, string>> {
  const { data } = await sb.from("competencies").select("id, description");
  return Object.fromEntries((data ?? []).filter((c) => c.description).map((c) => [c.id, c.description as string]));
}

/** Saklar fitur dari policy_settings (mis. feature.recitation), dengan fallback bila belum ada. */
export async function settingBool(sb: SupabaseClient, key: string, fallback: boolean): Promise<boolean> {
  const { data } = await sb.from("policy_settings").select("value").eq("key", key).maybeSingle();
  return typeof data?.value === "boolean" ? data.value : fallback;
}

/** Angka tunggal dari policy_settings (mis. pricing.group_per_session), dengan fallback bila belum ada. */
export async function settingNumber(sb: SupabaseClient, key: string, fallback: number): Promise<number> {
  const { data } = await sb.from("policy_settings").select("value").eq("key", key).maybeSingle();
  return typeof data?.value === "number" ? data.value : fallback;
}

/** Teks dari policy_settings (mis. payment.manual_instructions), dengan fallback bila belum ada. */
export async function settingText(sb: SupabaseClient, key: string, fallback = ""): Promise<string> {
  const { data } = await sb.from("policy_settings").select("value").eq("key", key).maybeSingle();
  return typeof data?.value === "string" ? data.value : fallback;
}

/** Pembayaran manual (transfer, dikonfirmasi admin) — bawaan selama MVP. */
export const isManualPayment = async (sb: SupabaseClient) => (await settingText(sb, "payment.mode", "manual")) === "manual";
