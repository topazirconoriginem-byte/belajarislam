import type { SupabaseClient } from "@supabase/supabase-js";
import type { Outcome } from "@/components/outcomes";

/** Silabus publik dewasa per kelas & pertemuan (`rpc_public_syllabus`, 0034; docs/SILABUS_Dewasa.md). */
export type CurriculumSession = { seq: number; title: string; summary: string | null; objectives: string | null; topics: string[] };
export type CurriculumLevel = {
  id: string; number: number; title: string; focus: string | null; learner: string | null; session_count: number; weeks: number | null;
  outcomes: Outcome[]; group_price: number; private: { product_id: string; price: number; minutes: number | null } | null; sessions: CurriculumSession[];
};
export type CurriculumProgram = { slug: string; title: string; summary: string | null; levels: CurriculumLevel[] };

/** "Tahsin Dewasa · Pemula 1" → "Pemula 1" */
export const levelName = (title: string) => title.split("·").pop()!.trim();
export const levelSlug = (title: string) => levelName(title).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const levelHref = (program: string, title: string) => `/program/${program}/${levelSlug(title)}`;

/** Poin latihan: satu baris = satu poin di `level_session_plans.objectives`. */
export const points = (s: string | null) => (s ?? "").split("\n").map((x) => x.replace(/^[-•]\s*/, "").trim()).filter(Boolean);

/** `null` bila silabus gagal dimuat, agar halaman menampilkan pesan, bukan data yang mungkin keliru. */
export async function getCurriculum(sb: SupabaseClient): Promise<CurriculumProgram[] | null> {
  try {
    const { data, error } = await sb.rpc("rpc_public_syllabus");
    return error || !Array.isArray(data) || !data.length ? null : (data as CurriculumProgram[]);
  } catch {
    return null;
  }
}
