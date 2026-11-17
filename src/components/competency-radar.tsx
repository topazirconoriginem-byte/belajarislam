"use client";
import { useEffect, useState } from "react";

type Comp = { competency_id: string; name: string; score: number | null; min_score: number; trend: number[] };

/**
 * Radar kompetensi (PRD §8.2: "radar/bar per kompetensi + tren"). Poligon skor terbaru
 * dibandingkan dengan ambang lulus; poligon digambar sekali saat muncul.
 * Butuh ≥3 kompetensi; bila kurang, komponen tidak dirender (bar list tetap tersedia).
 */
export function CompetencyRadar({ competencies }: { competencies: Comp[] }) {
  const [shown, setShown] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => setShown(true)); return () => cancelAnimationFrame(id); }, []);
  const n = competencies.length;
  if (n < 3) return null;
  const C = 110;
  const R = 78;
  const pt = (i: number, v: number) => {
    const a = (i / n) * 2 * Math.PI - Math.PI / 2;
    const r = (v / 4) * R * (shown ? 1 : 0.05);
    return `${C + r * Math.cos(a)},${C + r * Math.sin(a)}`;
  };
  const ring = (v: number) => competencies.map((_, i) => {
    const a = (i / n) * 2 * Math.PI - Math.PI / 2;
    return `${C + (v / 4) * R * Math.cos(a)},${C + (v / 4) * R * Math.sin(a)}`;
  }).join(" ");
  const scorePts = competencies.map((c, i) => pt(i, c.score ?? 0)).join(" ");
  const label = competencies.map((c) => `${c.name}: ${c.score ?? "belum dinilai"} dari 4`).join("; ");

  return (
    <figure className="mx-auto w-full max-w-[280px]">
      <svg viewBox="0 0 220 220" role="img" aria-label={`Radar kompetensi. ${label}`} className="w-full overflow-visible">
        {[1, 2, 3, 4].map((v) => <polygon key={v} points={ring(v)} fill="none" stroke="var(--line)" strokeWidth="1" />)}
        <polygon points={ring(competencies[0]?.min_score ?? 3)} fill="none" stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="4 4" />
        <polygon points={scorePts} fill="var(--brand)" fillOpacity=".18" stroke="var(--brand)" strokeWidth="2.5" strokeLinejoin="round"
          style={{ transition: "all 700ms cubic-bezier(.2,.8,.2,1)" }} />
        {competencies.map((c, i) => {
          const a = (i / n) * 2 * Math.PI - Math.PI / 2;
          const lx = C + (R + 22) * Math.cos(a);
          const ly = C + (R + 16) * Math.sin(a);
          return (
            <g key={c.competency_id}>
              {c.score != null && <circle cx={pt(i, c.score).split(",")[0]} cy={pt(i, c.score).split(",")[1]} r="3.5" fill={c.score >= c.min_score ? "var(--brand)" : "var(--tajwid-red)"} style={{ transition: "all 700ms" }} />}
              <text x={lx} y={ly} textAnchor={Math.abs(Math.cos(a)) < 0.2 ? "middle" : Math.cos(a) > 0 ? "start" : "end"} dominantBaseline="middle"
                fontSize="10" fill="var(--muted)">{c.name.replace(/\s*\(.+\)/, "")}</text>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-1 flex justify-center gap-4 text-xs text-muted">
        <span className="flex items-center gap-1"><span className="h-0.5 w-4 bg-brand" />Skor terbaru</span>
        <span className="flex items-center gap-1"><span className="h-0 w-4 border-t-2 border-dashed border-accent" />Ambang lulus</span>
      </figcaption>
    </figure>
  );
}
