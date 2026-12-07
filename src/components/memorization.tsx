import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SourceNote } from "./content";
import { ActionForm } from "./forms";
import { Badge, buttonClass, cx, Meter } from "./ui";
import { COLLECTION_LABEL, MEMO_LABEL, type MemoStatus } from "@/lib/syllabus";
import { markMemorizing } from "@/app/(app)/hafalan-actions";

export type MemoItem = {
  id: string; kind: string; collection: string; code: string; title: string; title_ar: string | null;
  quran_range: { surah: number; from: number; to: number } | null; text_ar: string | null; translit: string | null;
  translation: string | null; source_note: string | null; segments: string[]; sort_order: number; text_reviewed_at: string | null;
};
export type MemoProgress = { item_id: string; status: MemoStatus; note: string | null; verified_at: string | null };

export const COLLECTIONS = ["doa", "juz30", "pilihan"] as const;
const tone = (s: MemoStatus | undefined) => (s === "lancar" || s === "mutqin" ? "ok" : s === "proses" ? "warn" : "neutral") as "ok" | "warn" | "neutral";

/** Item yang relevan untuk segmen peserta (remaja mengikuti jalur dewasa). */
export function itemsForSegment(items: MemoItem[], segment: string | null) {
  return items.filter((i) => !i.segments.length || !segment || i.segments.includes(segment) || (segment === "minor" && i.segments.includes("adult")));
}

export async function loadMemorization(sb: SupabaseClient, learnerId: string) {
  const [{ data: items }, { data: progress }, { data: seg }] = await Promise.all([
    sb.from("memorization_items").select("id, kind, collection, code, title, title_ar, quran_range, text_ar, translit, translation, source_note, segments, sort_order, text_reviewed_at").eq("active", true).order("sort_order"),
    sb.from("memorization_progress").select("item_id, status, note, verified_at").eq("user_id", learnerId),
    sb.rpc("learner_segment", { p_user: learnerId }),
  ]);
  const all = itemsForSegment((items ?? []) as MemoItem[], (seg as string | null) ?? null);
  return { items: all, progress: new Map(((progress ?? []) as MemoProgress[]).map((p) => [p.item_id, p])) };
}

/** Ringkasan "x/y lancar" per koleksi — kartu orang tua & dashboard. */
export function MemoSummary({ items, progress }: { items: MemoItem[]; progress: Map<string, MemoProgress> }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {COLLECTIONS.map((c) => {
        const list = items.filter((i) => i.collection === c);
        if (!list.length) return null;
        const done = list.filter((i) => ["lancar", "mutqin"].includes(progress.get(i.id)?.status ?? "")).length;
        return <div key={c}><Meter label={`${COLLECTION_LABEL[c]}: ${done}/${list.length} lancar`} value={Math.round((100 * done) / list.length)} /></div>;
      })}
    </div>
  );
}

/**
 * Daftar hafalan per koleksi. `learnerId` + `canMark` → tombol "Tandai sedang menghafal";
 * `setorHref` → tautan setor hafalan (bila setoran aktif untuk kelas peserta).
 */
export function MemoList({ items, progress, learnerId, canMark, setorHref, collection }: {
  items: MemoItem[]; progress: Map<string, MemoProgress>; learnerId: string; canMark: boolean;
  setorHref?: (itemId: string) => string | null; collection?: string;
}) {
  const cols = COLLECTIONS.filter((c) => !collection || c === collection);
  return (
    <div className="space-y-6">
      {cols.map((c) => {
        const list = items.filter((i) => i.collection === c);
        if (!list.length) return null;
        return (
          <section key={c} className="space-y-2">
            <h2 className="text-lg font-semibold">{COLLECTION_LABEL[c]}</h2>
            <ul className="grid gap-2 md:grid-cols-2">
              {list.map((i) => {
                const p = progress.get(i.id);
                const st = p?.status ?? "belum";
                const href = setorHref?.(i.id);
                return (
                  <li key={i.id}>
                    <details className={cx("rounded-2xl border bg-surface p-3", st === "lancar" || st === "mutqin" ? "border-ok/40" : "border-line")}>
                      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2">
                        <span className="font-medium">{i.title}{i.quran_range && i.kind === "surah" && <span className="ml-1 text-xs text-muted">· {i.quran_range.to} ayat</span>}</span>
                        <Badge tone={tone(st)}>{MEMO_LABEL[st]}</Badge>
                      </summary>
                      <div className="mt-2 space-y-2 text-sm">
                        {/* Doa memakai .arabic (Amiri); ayat/surat memakai .quran (font MSI) */}
                        {i.text_ar && <p className={i.kind === "dua" ? "arabic text-ink" : "quran text-ink"} dir="rtl" lang="ar">{i.text_ar}</p>}
                        {i.translit && <p className="italic text-ink-2">{i.translit}</p>}
                        {i.translation && <p>{i.translation}</p>}
                        {i.source_note && <SourceNote>Sumber: {i.source_note}</SourceNote>}
                        {i.kind === "dua" && !i.text_reviewed_at && <p className="text-xs text-warn">Teks menunggu tinjauan tim peninjau materi.</p>}
                        {i.quran_range && <p className="text-xs text-muted">QS {i.quran_range.surah}:{i.quran_range.from}–{i.quran_range.to} · baca dari mushaf atau materi kelas.</p>}
                        {p?.note && <p className="rounded-xl bg-brand-soft px-3 py-2"><b>Catatan pengajar:</b> {p.note}</p>}
                        <div className="flex flex-wrap items-center gap-2">
                          {canMark && st === "belum" && (
                            <ActionForm action={markMemorizing} className="inline">
                              <input type="hidden" name="learner_id" value={learnerId} /><input type="hidden" name="item_id" value={i.id} />
                              <button className={buttonClass("secondary")}>Tandai sedang menghafal</button>
                            </ActionForm>
                          )}
                          {href && st !== "mutqin" && <Link href={href} className={buttonClass("primary")}>Setor hafalan</Link>}
                          {(st === "proses") && !href && <span className="text-xs text-muted">Perdengarkan hafalan ke pengajar di sesi; pengajar yang menandai lancar.</span>}
                        </div>
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
