"use client";
import { useEffect, useRef, useState } from "react";
import type WaveSurfer from "wavesurfer.js";
import { Card } from "./ui";
import { IconPause, IconPlay } from "./icons";

export type Annotation = { id?: string; timestamp_ms: number; comment: string | null; audioSrc?: string | null };

const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;

/**
 * Waveform + penanda komentar bertanda waktu. Dipakai peserta (lihat koreksi) dan pengajar
 * (onAddAt → menambah komentar di posisi pemutaran saat ini).
 */
export function AnnotatedPlayer({ src, annotations, onAddAt }: { src: string; annotations: Annotation[]; onAddAt?: (ms: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const ws = useRef<WaveSurfer | null>(null);
  const [duration, setDuration] = useState(0);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    let destroyed = false;
    (async () => {
      const { default: WS } = await import("wavesurfer.js");
      if (destroyed || !box.current) return;
      const css = getComputedStyle(document.documentElement);
      const w = WS.create({
        container: box.current, url: src, height: 72, barWidth: 2, barGap: 1, barRadius: 2,
        waveColor: css.getPropertyValue("--line").trim() || "#e2e8f0", progressColor: css.getPropertyValue("--brand").trim() || "#2563eb",
      });
      w.on("ready", (d) => setDuration(d * 1000));
      w.on("play", () => setPlaying(true));
      w.on("pause", () => setPlaying(false));
      w.on("error", () => setFailed(true));
      ws.current = w;
    })();
    return () => { destroyed = true; ws.current?.destroy(); };
  }, [src]);

  const seek = (ms: number) => { if (ws.current && duration) { ws.current.seekTo(Math.min(1, ms / duration)); ws.current.play(); } };

  return (
    <Card className="space-y-3">
      {failed ? <audio src={src} controls className="w-full" /> : (
        <>
          <div className="relative">
            <div ref={box} aria-label="Gelombang suara rekaman" />
            {duration > 0 && annotations.map((a, i) => (
              <button key={i} title={a.comment ?? "Contoh audio"} onClick={() => seek(a.timestamp_ms)}
                className="absolute -top-1.5 h-3 w-3 -translate-x-1/2 rotate-45 bg-accent ring-2 ring-surface" aria-label={`Lompat ke ${mmss(a.timestamp_ms)}`} style={{ left: `${(a.timestamp_ms / duration) * 100}%` }} />
            ))}
          </div>
          <div className="flex gap-2">
            <button onClick={() => ws.current?.playPause()} aria-label={playing ? "Jeda" : "Putar"} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-brand-ink transition-colors hover:bg-cta-hover">{playing ? <IconPause size={18} /> : <IconPlay size={18} />}{playing ? "Jeda" : "Putar"}</button>
            {onAddAt && <button onClick={() => onAddAt(Math.round((ws.current?.getCurrentTime() ?? 0) * 1000))} className="min-h-11 rounded-lg border border-ink/20 px-4 text-sm font-semibold hover:bg-brand-soft/50">+ Komentar di posisi ini</button>}
          </div>
        </>
      )}
      {annotations.length > 0 && (
        <ol className="space-y-2">
          {annotations.map((a, i) => (
            <li key={i} className="rounded-lg bg-brand-soft p-3 text-sm">
              <button onClick={() => seek(a.timestamp_ms)} className="font-mono font-semibold text-brand">{mmss(a.timestamp_ms)}</button>{" "}
              {a.comment}
              {a.audioSrc && <audio src={a.audioSrc} controls className="mt-2 w-full" preload="none" />}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
