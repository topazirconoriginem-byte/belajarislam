import type { SupabaseClient } from "@supabase/supabase-js";
import { segmentOn } from "./features";

export type TopicRow = {
  id: string; parent_id: string | null; code: string; title: string; summary: string | null; node_type: "pillar" | "component" | "subcomponent" | "topic";
  segments: string[]; depth_note: Record<string, string>; sort_order: number; active: boolean;
};

/** Topik untuk segmen yang sedang dilayani (kosong = semua segmen). */
const taught = (r: TopicRow) => !r.segments.length || r.segments.some(segmentOn);

export type TopicOption = { id: string; title: string; group: string };

/** Topik daun untuk pemilih (rencana sesi, materi), dikelompokkan per komponen/subkomponen. */
export async function topicOptions(sb: SupabaseClient): Promise<TopicOption[]> {
  const { data } = await sb.from("syllabus_topics").select("id, parent_id, code, title, summary, node_type, segments, depth_note, sort_order, active").eq("active", true);
  const rows = ((data ?? []) as TopicRow[]).filter(taught);
  const by = new Map(rows.map((r) => [r.id, r]));
  return rows.filter((r) => r.node_type === "topic").sort((a, b) => a.code.localeCompare(b.code)).map((t) => {
    const parent = t.parent_id ? by.get(t.parent_id) : undefined;
    return { id: t.id, title: t.title, group: parent?.title ?? "" };
  });
}

export const MEMO_STATUS = ["belum", "proses", "lancar", "mutqin"] as const;
export type MemoStatus = (typeof MEMO_STATUS)[number];
export const MEMO_LABEL: Record<MemoStatus, string> = { belum: "Belum", proses: "Sedang menghafal", lancar: "Lancar", mutqin: "Mutqin" };
export const COLLECTION_LABEL: Record<string, string> = { doa: "Doa harian", juz30: "Juz 30", pilihan: "Surat pilihan" };
