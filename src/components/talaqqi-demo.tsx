"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { IconPause, IconPlay, IconReplay } from "./icons";

/**
 * Demo talaqqi di hero: memutar "setoran" contoh — gelombang suara berjalan, kata yang dibaca
 * disorot, dan koreksi pengajar muncul tepat di detiknya. Diputar sekali saat terlihat;
 * dengan prefers-reduced-motion langsung menampilkan hasil akhir.
 */
const DURATION = 8000;
const WORDS = [
  { t: 0, ar: "بِسْمِ" }, { t: 900, ar: "اللَّهِ" }, { t: 1900, ar: "الرَّحْمَٰنِ" }, { t: 3000, ar: "الرَّحِيمِ" },
  { t: 4200, ar: "الْحَمْدُ" }, { t: 5100, ar: "لِلَّهِ" }, { t: 6000, ar: "رَبِّ" }, { t: 6800, ar: "الْعَالَمِينَ" },
];
const MARKS = [
  { t: 2300, tone: "red" as const, title: "Panjang bacaan (mad)", body: "Panjangkan “raḥmā” dua ketukan, jangan lebih." },
  { t: 5300, tone: "green" as const, title: "Lafaz Allah", body: "Bunyi tebal pada “lillāh” sudah tepat." },
];
const SCORES = [
  { name: "Panjang-pendek", from: 2, to: 3 },
  { name: "Pelafalan huruf", from: 3, to: 3 },
  { name: "Kelancaran", from: 3, to: 4 },
];
const BARS = 56;

function bars() {
  // Gelombang deterministik (tanpa Math.random agar SSR = klien)
  return Array.from({ length: BARS }, (_, i) => {
    const word = Math.sin(i * 0.55) * 0.5 + 0.5;
    const grain = Math.sin(i * 2.3 + 1) * 0.25 + 0.25;
    const gap = i % 7 === 6 ? 0.25 : 1;
    // dibulatkan: Math.sin bisa berbeda di digit terakhir antara Node & browser (hydration)
    return Math.round(Math.max(0.12, (0.35 + word * 0.45 + grain * 0.3) * gap) * 100) / 100;
  });
}

const HEIGHTS = bars();

export function TalaqqiDemo() {
  const heights = HEIGHTS;
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const raf = useRef(0);
  const start = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const autoplayed = useRef(false);

  const stop = useCallback(() => { cancelAnimationFrame(raf.current); setPlaying(false); }, []);

  const play = useCallback((from = 0) => {
    cancelAnimationFrame(raf.current);
    start.current = performance.now() - from;
    setPlaying(true);
    const step = (now: number) => {
      const el = Math.min(DURATION, now - start.current);
      setT(el);
      if (el < DURATION) raf.current = requestAnimationFrame(step);
      else setPlaying(false);
    };
    raf.current = requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const id = requestAnimationFrame(() => setT(DURATION));
      return () => cancelAnimationFrame(id);
    }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !autoplayed.current) { autoplayed.current = true; play(0); }
    }, { threshold: 0.5 });
    if (box.current) io.observe(box.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf.current); };
  }, [play]);

  const progress = t / DURATION;
  const activeWord = WORDS.findLastIndex((w) => w.t <= t);
  const shown = MARKS.filter((m) => m.t <= t);
  const done = t >= DURATION;
  const sec = (ms: number) => `0:${String(Math.floor(ms / 1000)).padStart(2, "0")}`;

  return (
    <div ref={box} className="relative min-w-0 rounded-[28px] border border-line bg-surface p-5 shadow-[0_30px_60px_-30px_rgba(20,33,61,.45)] sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-brand-soft font-display text-lg font-bold text-brand">A</span>
          <div className="leading-tight">
            <p className="font-semibold">Setoran Aisyah</p>
            <p className="text-sm text-muted">Level 1 · Al-Fātiḥah 1–2</p>
          </div>
        </div>
        <span className={`rounded-full px-3 py-1 text-sm font-semibold transition-colors ${done ? "bg-ok-soft text-ok" : "bg-accent-soft text-accent"}`}>
          {done ? "Diterima" : "Sedang dikoreksi"}
        </span>
      </div>

      <p className="quran mt-4 !text-[1.65rem] !leading-[2.1]" lang="ar" dir="rtl" aria-label="Bismillāhirraḥmānirraḥīm. Alḥamdulillāhi rabbil ‘ālamīn">
        {WORDS.map((w, i) => (
          <span key={i} className={`rounded-md px-0.5 transition-colors duration-200 ${i === activeWord && playing ? "bg-accent-soft text-ink" : i <= activeWord ? "text-ink" : "text-muted/60"}`}>
            {w.ar}{" "}
          </span>
        ))}
      </p>

      <p className="-mt-1 text-sm italic text-muted">bismillāhir-raḥmānir-raḥīm. al-ḥamdu lillāhi rabbil-‘ālamīn</p>
      <p className="text-sm text-muted">Dengan nama Allah Yang Maha Pengasih, Maha Penyayang. Segala puji bagi Allah, Tuhan seluruh alam.</p>

      {/* Gelombang + penanda koreksi */}
      <div className="relative mt-3">
        <button
          type="button"
          className="absolute inset-0 z-10 cursor-pointer rounded-xl"
          aria-label="Lompat ke posisi pada rekaman"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            play(((e.clientX - r.left) / r.width) * DURATION);
          }}
        />
        <svg viewBox={`0 0 ${BARS * 6} 64`} className="h-16 w-full" preserveAspectRatio="none" aria-hidden>
          {heights.map((h, i) => {
            const x = i * 6 + 1.5;
            const played = i / BARS < progress;
            return <rect key={i} x={x} y={32 - h * 28} width="3" height={h * 56} rx="1.5"
              fill={played ? "var(--brand)" : "var(--line)"} className="transition-[fill] duration-150" />;
          })}
          <rect x={progress * BARS * 6} y="0" width="2" height="64" fill="var(--accent)" />
        </svg>
        {MARKS.map((m) => {
          const visible = m.t <= t;
          return (
            <span key={m.t} aria-hidden
              className={`absolute -top-2 h-4 w-4 -translate-x-1/2 rounded-full ring-4 ring-surface ${m.tone === "red" ? "bg-tajwid-red" : "bg-tajwid-green"} ${visible ? "animate-[pop_.45s_ease-out_both]" : "opacity-0"}`}
              style={{ left: `${(m.t / DURATION) * 100}%` }} />
          );
        })}
      </div>

      <div className="mt-2 flex items-center justify-between text-sm text-muted">
        <button type="button" onClick={() => (playing ? stop() : play(done ? 0 : t))}
          className="inline-flex min-h-10 items-center gap-2 rounded-full bg-brand px-4 font-semibold text-brand-ink">
          {playing ? <IconPause size={16} /> : done ? <IconReplay size={16} /> : <IconPlay size={16} />}
          {playing ? "Jeda" : done ? "Putar ulang" : "Putar"}
        </button>
        <span className="tabular-nums">{sec(t)} / {sec(DURATION)}</span>
      </div>

      <ul className="mt-4 space-y-2" aria-live="polite">
        {shown.map((m) => (
          <li key={m.t} className="flex gap-3 rounded-2xl bg-bg p-3 animate-[pop_.4s_ease-out_both]">
            <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${m.tone === "red" ? "bg-tajwid-red" : "bg-tajwid-green"}`} />
            <div className="text-sm">
              <p><b>{m.title}</b> <span className="text-muted">pada {sec(m.t)}</span></p>
              <p className="text-muted">{m.body}</p>
            </div>
          </li>
        ))}
      </ul>

      <div className={`mt-4 grid grid-cols-3 gap-2 transition-opacity duration-500 ${done ? "opacity-100" : "opacity-40"}`}>
        {SCORES.map((s) => {
          const v = done ? s.to : s.from;
          return (
            <div key={s.name} className="rounded-xl border border-line p-2 text-center">
              <p className="text-xs text-muted">{s.name}</p>
              <p className="font-display text-xl font-bold tabular-nums">{v}<span className="text-sm font-normal text-muted">/4</span></p>
              <div className="mt-1 flex gap-0.5" aria-hidden>
                {[1, 2, 3, 4].map((n) => <span key={n} className={`h-1 flex-1 rounded-full transition-colors duration-500 ${n <= v ? "bg-brand" : "bg-line"}`} />)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
