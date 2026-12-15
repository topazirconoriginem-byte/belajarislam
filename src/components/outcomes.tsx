import { Badge } from "./ui";

/** Capaian & kriteria lulus per bidang (`levels.outcomes`, docs/SILABUS_Dewasa.md). */
export type Outcome = {
  key: string; title: string; outcome: string; method: "count" | "target"; total?: number | null; min?: number | null; practice: boolean;
};

/** Baris `rpc_outcome_status`: capaian + hasil uji terbaru seorang peserta. */
export type OutcomeStatus = {
  key: string; title: string; outcome: string; method: "count" | "target"; total: number | null; min_correct: number | null; practice: boolean;
  correct: number | null; ok: boolean | null; passed: boolean | null; note: string | null; assessed_at: string | null; attempts: number;
};

export function criteriaText(o: { method: string; total?: number | null; min?: number | null; practice: boolean }) {
  if (o.method === "target") return "Target hafalan tercapai";
  return `Minimal ${o.min} dari ${o.total} benar${o.practice ? " dan praktik tepat" : ""}`;
}

function resultText(o: OutcomeStatus) {
  if (o.method === "target") return o.ok ? "Target tercapai" : "Target belum tercapai";
  return `${o.correct}/${o.total} benar${o.practice ? ` · praktik ${o.ok ? "tepat" : "belum tepat"}` : ""}`;
}

export function OutcomeList({ items }: { items: OutcomeStatus[] }) {
  return (
    <ul className="space-y-2">
      {items.map((o) => (
        <li key={o.key} className="rounded-2xl border border-line p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <b>{o.title}</b>
            {o.passed == null ? <Badge>Belum diuji</Badge> : <Badge tone={o.passed ? "ok" : "warn"}>{o.passed ? "Lulus" : "Belum lulus"}</Badge>}
          </div>
          <p className="mt-1 text-muted">{o.outcome}</p>
          <p className="mt-1 text-xs text-muted">Syarat: {criteriaText({ ...o, min: o.min_correct })}</p>
          {o.passed != null && <p className="mt-1">{resultText(o)}{o.attempts > 1 && <span className="text-muted"> · uji ke-{o.attempts}</span>}</p>}
          {o.note && <p className="mt-1">“{o.note}”</p>}
        </li>
      ))}
    </ul>
  );
}
