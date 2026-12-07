"use client";
import { useRef, useState } from "react";
import { IconPause, IconPlay } from "./icons";

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Pemutar audio ringkas (board §7): tombol putar, bilah progres, waktu. Beri `key={src}` saat src berganti. */
export function AudioPlayer({ src, label = "Audio", autoPlay = false }: { src: string; label?: string; autoPlay?: boolean }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const [d, setD] = useState(0);
  const toggle = () => { const a = ref.current; if (!a) return; if (a.paused) void a.play(); else a.pause(); };
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-2 shadow-sm">
      <audio ref={ref} src={src} autoPlay={autoPlay} preload="metadata"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setT(e.currentTarget.currentTime)} onLoadedMetadata={(e) => setD(e.currentTarget.duration || 0)} />
      <button type="button" onClick={toggle} aria-label={playing ? `Jeda ${label}` : `Putar ${label}`}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand text-brand-ink transition-colors hover:bg-cta-hover">
        {playing ? <IconPause size={18} /> : <IconPlay size={18} />}
      </button>
      <span className="hidden text-sm font-medium sm:block">{label}</span>
      <input type="range" min={0} max={d || 0} step={0.1} value={t} aria-label={`Posisi ${label}`}
        onChange={(e) => { if (ref.current) ref.current.currentTime = Number(e.target.value); }}
        className="h-1.5 min-w-0 flex-1 cursor-pointer accent-brand" />
      <span className="shrink-0 font-mono text-xs tabular-nums text-muted">{mmss(t)} / {mmss(d)}</span>
    </div>
  );
}
