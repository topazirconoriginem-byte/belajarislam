"use client";
import { useState } from "react";
import { IconAward, IconChat, IconMic, IconMushaf, IconReplay, IconUsers } from "./icons";

/** Siklus talaqqi (PRD §5.2) sebagai lingkaran yang dapat dijelajahi. */
const STEPS = [
  { icon: IconMushaf, title: "Belajar mandiri", body: "Video dan audio 5–10 menit. Ulangi potongan bacaan dengan pengulangan A-B sampai lidah terbiasa." },
  { icon: IconUsers, title: "Kelas online", body: "Lewat video call, pengajar mencontohkan, lalu kamu membaca bergiliran. Kelas kelompok 5–10 orang atau privat berdua." },
  { icon: IconMic, title: "Rekam bacaan", body: "Rekam bacaanmu dari ponsel kapan saja — ini disebut setoran. Hanya pengajar dan pengawasnya yang mendengar." },
  { icon: IconChat, title: "Dikoreksi", body: "Nilai per kemampuan (skala 1–4), komentar tepat di detik yang keliru, dan contoh suara bacaan yang benar." },
  { icon: IconReplay, title: "Perbaiki", body: "Bila diminta mengulang, rekam lagi. Bandingkan rekaman pertamamu dengan yang terbaru." },
  { icon: IconAward, title: "Ujian & sertifikat", body: "Ujian kenaikan level (munaqasyah) dinilai pengajar dan disetujui pengajar senior. Lulus berarti sertifikat penyelesaian level terbit dan kamu naik level." },
];

export function TalaqqiLoop() {
  const [active, setActive] = useState(2);
  const R = 120;
  const cx = 160;
  const cy = 160;
  const step = STEPS[active];
  const Icon = step.icon;

  return (
    <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-[340px_1fr]">
      <div className="relative mx-auto aspect-square w-full max-w-[340px]">
        <svg viewBox="0 0 320 320" className="absolute inset-0 h-full w-full" aria-hidden>
          <circle cx={cx} cy={cy} r={R} fill="none" stroke="var(--line)" strokeWidth="2" strokeDasharray="4 6" />
          <circle cx={cx} cy={cy} r={R} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round"
            strokeDasharray={`${(2 * Math.PI * R * (active + 1)) / STEPS.length} 999`}
            transform={`rotate(-90 ${cx} ${cy})`} className="transition-[stroke-dasharray] duration-500" />
        </svg>
        <div className="absolute inset-[28%] grid place-items-center rounded-full bg-brand-soft text-center">
          <div>
            <Icon size={34} className="mx-auto text-brand" />
            <p className="mt-1 font-display text-lg font-bold leading-tight">{step.title}</p>
          </div>
        </div>
        <ol>
          {STEPS.map((s, i) => {
            const a = (i / STEPS.length) * 2 * Math.PI - Math.PI / 2;
            const x = Math.round(((cx + R * Math.cos(a)) / 320) * 10000) / 100;
            const y = Math.round(((cy + R * Math.sin(a)) / 320) * 10000) / 100;
            const I = s.icon;
            return (
              <li key={s.title} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${y}%` }}>
                <button type="button" onClick={() => setActive(i)} aria-pressed={i === active} aria-label={`${i + 1}. ${s.title}`}
                  className={`grid h-12 w-12 place-items-center rounded-full border-2 transition-all duration-300 ${i === active ? "scale-110 border-accent bg-cta text-cta-ink" : i < active ? "border-brand bg-surface text-brand" : "border-line bg-surface text-muted hover:border-brand"}`}>
                  <I size={20} />
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="max-w-md" aria-live="polite">
        <p className="text-sm font-semibold text-warn">Langkah {active + 1} dari {STEPS.length}</p>
        <h3 className="mt-1 text-3xl font-bold">{step.title}</h3>
        <p className="mt-3 text-lg text-muted">{step.body}</p>
        <div className="mt-6 flex gap-2">
          <button type="button" onClick={() => setActive((active + STEPS.length - 1) % STEPS.length)} className="min-h-11 rounded-full border border-line px-4 font-semibold hover:bg-brand-soft">Sebelumnya</button>
          <button type="button" onClick={() => setActive((active + 1) % STEPS.length)} className="min-h-11 rounded-full bg-brand px-5 font-semibold text-brand-ink">Berikutnya</button>
        </div>
      </div>
    </div>
  );
}
