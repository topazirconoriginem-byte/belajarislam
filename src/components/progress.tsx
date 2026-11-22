import { Badge, Meter } from "./ui";
import { CompetencyRadar } from "./competency-radar";

export type Progress = {
  engagement: {
    pct: number | null;
    attendance: { done: number; total: number; pct: number | null };
    recitation: { done: number; total: number; pct: number | null };
    lessons: { done: number; total: number; pct: number | null };
  };
  mastery: {
    pct: number | null;
    met: number;
    required: number;
    /** 'session' bila penguasaan dihitung dari nilai per sesi (belum ada skor rubrik). */
    source?: "rubric" | "session";
    session_avg?: number | null;
    session_scored?: number;
    competencies: { competency_id: string; name: string; required: boolean; min_score: number; score: number | null; trend: number[] }[];
  };
};

const SCORE_LABEL = ["", "Belum", "Berkembang", "Cakap", "Mahir"];

/** Label sumbu Penguasaan: dari kompetensi rubrik, atau dari rata-rata nilai sesi pengajar. */
export function masteryLabel(p: Progress) {
  return p.mastery.source === "session"
    ? `Rata-rata nilai sesi ${p.mastery.session_avg ?? "-"}/5 (${p.mastery.session_scored ?? 0} sesi dinilai)`
    : `Kompetensi wajib tercapai (${p.mastery.met}/${p.mastery.required})`;
}

/** §8: dua sumbu terpisah — tidak pernah digabung menjadi satu angka. */
export function ProgressPanel({ p, descriptions = {} }: { p: Progress; descriptions?: Record<string, string> }) {
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="space-y-3">
        <h3 className="font-semibold">Keterlibatan <span className="text-sm font-normal text-muted">— seberapa rajin belajar</span></h3>
        <Meter label="Keterlibatan level" value={p.engagement.pct} />
        <ul className="space-y-1 text-sm text-muted">
          <li>Kehadiran: {p.engagement.attendance.done}/{p.engagement.attendance.total} sesi</li>
          {p.engagement.recitation.total > 0 && <li>Setoran wajib: {p.engagement.recitation.done}/{p.engagement.recitation.total}</li>}
          <li>Materi mandiri: {p.engagement.lessons.done}/{p.engagement.lessons.total}</li>
        </ul>
      </div>
      <div className="space-y-3">
        <h3 className="font-semibold">Penguasaan <span className="text-sm font-normal text-muted">— seberapa baik bacaan</span></h3>
        <Meter label={masteryLabel(p)} value={p.mastery.pct} />
        <CompetencyRadar competencies={p.mastery.competencies} />
        <ul className="space-y-2">
          {p.mastery.competencies.map((c) => (
            <li key={c.competency_id} className="text-sm">
              <div className="flex items-center justify-between gap-2">
                <span>{c.name}{!c.required && <span className="text-muted"> (opsional)</span>}</span>
                {c.score == null ? <Badge>Belum dinilai</Badge> : <Badge tone={c.score >= c.min_score ? "ok" : "warn"}>{c.score} · {SCORE_LABEL[c.score]}</Badge>}
              </div>
              <div className="mt-1 flex h-1.5 gap-0.5" aria-label="Skala 1–4">
                {[1, 2, 3, 4].map((n) => <div key={n} className={`flex-1 rounded ${c.score && n <= c.score ? "bg-brand" : "bg-brand-soft"} ${n === c.min_score ? "ring-1 ring-accent" : ""}`} />)}
              </div>
              {descriptions[c.competency_id] && <p className="mt-0.5 text-xs text-muted">{descriptions[c.competency_id]}</p>}
              {c.trend.length > 1 && <div className="mt-0.5 text-xs text-muted">Tren: {c.trend.join(" → ")}</div>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
