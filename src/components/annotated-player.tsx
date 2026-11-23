"use client";
import { useEffect, useRef, useState } from "react";
import type WaveSurfer from "wavesurfer.js";
import { Card } from "./ui";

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
        waveColor: css.getPropertyValue("--line").trim() || "#dce0c2", progressColor: css.getPropertyValue("--brand").trim() || "#155332",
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
                className="absolute -top-1 h-3 w-3 -translate-x-1/2 rounded-full bg-accent ring-2 ring-surface" style={{ left: `${(a.timestamp_ms / duration) * 100}%` }} />
            ))}
          </div>
          <div className="flex gap-2">
            <button onClick={() => ws.current?.playPause()} className="min-h-11 rounded-xl bg-brand px-4 text-sm font-semibold text-brand-ink">{playing ? "Jeda" : "Putar"}</button>
            {onAddAt && <button onClick={() => onAddAt(Math.round((ws.current?.getCurrentTime() ?? 0) * 1000))} className="min-h-11 rounded-xl border border-line px-4 text-sm font-semibold">+ Komentar di posisi ini</button>}
          </div>
        </>
      )}
      {annotations.length > 0 && (
        <ol className="space-y-2">
          {annotations.map((a, i) => (
            <li key={i} className="rounded-xl bg-brand-soft p-3 text-sm">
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
