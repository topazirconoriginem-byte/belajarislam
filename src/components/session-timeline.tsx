import Link from "next/link";
import { Badge, cx } from "@/components/ui";
import { IconCheck, IconLock } from "@/components/icons";
import { fmtDateTime, label } from "@/lib/format";

export type OutlineRow = {
  seq: number; session_id: string | null; start_at: string | null; end_at: string | null; status: string;
  title: string; summary: string | null; objectives: string | null; body_md: string | null;
  lessons: { id: string; title: string; kind: string; est_minutes: number }[] | null;
  unlocked: boolean; unlock_at: string | null;
};

type Phase = "done" | "now" | "next" | "later" | "cancelled";

/** Fase tiap sesi relatif terhadap `now` (ms) — dihitung sekali oleh pemanggil (lint purity). */
export function sessionPhases(rows: OutlineRow[], now: number): Map<number, Phase> {
  const m = new Map<number, Phase>();
  let nextMarked = false;
  for (const r of rows) {
    const start = r.start_at ? new Date(r.start_at).getTime() : null;
    const end = r.end_at ? new Date(r.end_at).getTime() : null;
    let ph: Phase;
    // Nomor sesi yang batal bisa dipakai lagi oleh sesi pengganti: fase sesi pengganti yang menang
    if (r.status === "cancelled") { if (!m.has(r.seq)) m.set(r.seq, "cancelled"); continue; }
    if (r.status === "completed" || (end !== null && end < now)) ph = "done";
    else if (start !== null && start <= now && (end === null || end >= now)) ph = "now";
    else if (!nextMarked) { ph = "next"; nextMarked = true; }
    else ph = "later";
    if (ph === "now") nextMarked = true;
    m.set(r.seq, ph);
  }
  return m;
}

/**
 * Timeline N sesi kelas. Mode `public` hanya menampilkan judul/ringkasan/tanggal;
 * mode `member` menampilkan materi yang sudah terbuka, presensi, dan tombol masuk.
 */
export function SessionTimeline({
  rows, tz, now, mode = "member", attendance, notes, grades, classId,
}: {
  rows: OutlineRow[]; tz: string; now: number; mode?: "member" | "public";
  attendance?: Map<string, string>; notes?: Map<string, string | null>;
  /** Nilai 1–5 & catatan pengajar per sesi untuk peserta ini (key: session_id). */
  grades?: Map<string, { score: number | null; teacher_note: string | null }>;
  classId?: string;
}) {
  const phases = sessionPhases(rows, now);
  return (
    <ol className="relative space-y-3 before:absolute before:bottom-2 before:left-[15px] before:top-2 before:w-px before:bg-line">
      {rows.map((r) => {
        const ph = r.status === "cancelled" ? "cancelled" : phases.get(r.seq)!;
        const att = r.session_id ? attendance?.get(r.session_id) : undefined;
        const note = r.session_id ? notes?.get(r.session_id) : undefined;
        const grade = r.session_id ? grades?.get(r.session_id) : undefined;
        return (
          <li key={`${r.seq}-${r.session_id ?? r.start_at}`} className="relative pl-11">
            <span className={cx(
              "absolute left-0 top-1 grid size-8 place-items-center rounded-full border text-xs font-bold tabular-nums",
              ph === "done" ? "border-brand bg-brand text-brand-ink" : ph === "now" || ph === "next" ? "border-brand bg-brand-soft text-brand" : "border-line bg-surface text-muted",
            )}>
              {ph === "done" ? <IconCheck size={14} /> : r.seq}
            </span>
            <div className={cx("rounded-2xl border p-3", ph === "now" || ph === "next" ? "border-brand bg-brand-soft/40" : "border-line bg-surface", ph === "cancelled" && "opacity-60")}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted">Sesi {r.seq}</span>
                {ph === "now" && <Badge tone="ok">Berlangsung</Badge>}
                {ph === "next" && mode === "member" && <Badge tone="warn">Berikutnya</Badge>}
                {ph === "cancelled" && <Badge tone="danger">Dibatalkan</Badge>}
                {att && <Badge tone={["present", "late"].includes(att) ? "ok" : "warn"}>{label(att)}</Badge>}
                {grade?.score != null && <Badge tone="ok">Nilai {grade.score}/5</Badge>}
                {r.start_at && <span className="ml-auto text-xs text-muted">{fmtDateTime(r.start_at, tz)}</span>}
              </div>
              <h3 className="mt-1 font-semibold">{r.title}</h3>
              {r.summary && <p className="text-sm text-muted">{r.summary}</p>}

              {mode === "member" && (r.unlocked ? (
                <div className="mt-2 space-y-2">
                  {r.objectives && <p className="text-sm"><b>Target:</b> {r.objectives}</p>}
                  {r.body_md && <div className="whitespace-pre-line rounded-xl bg-surface p-3 text-sm leading-relaxed">{r.body_md}</div>}
                  {!!r.lessons?.length && (
                    <ul className="space-y-1">
                      {r.lessons.map((l) => (
                        <li key={l.id}><Link href={`/belajar/lesson/${l.id}${classId ? `?kelas=${classId}` : ""}`} className="text-sm text-brand underline">{l.title}</Link> <span className="text-xs text-muted">· {l.est_minutes} mnt</span></li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : r.unlock_at && ph !== "cancelled" && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-muted"><IconLock size={14} /> Materi terbuka {fmtDateTime(r.unlock_at, tz)}</p>
              ))}
              {mode === "member" && grade?.teacher_note && <p className="mt-2 rounded-xl bg-accent-soft/40 p-2 text-sm">Catatan untuk peserta: {grade.teacher_note}</p>}
              {mode === "member" && note && <p className="mt-2 text-xs text-muted">Materi dibahas: {note}</p>}
              {mode === "member" && r.session_id && r.status === "scheduled" && (ph === "now" || ph === "next") && (
                <a href={`/api/sesi/${r.session_id}/masuk`} className="mt-2 inline-block text-sm font-semibold text-brand">Masuk sesi →</a>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
