"use client";
import { useEffect, useRef, useState } from "react";
import * as tus from "tus-js-client";
import { createClient } from "@/lib/supabase/client";
import { Button, Notice } from "./ui";
import { IconMic } from "./icons";

/**
 * Perekam setoran (FR-STR-01..04):
 * - cek mikrofon, rekam, putar ulang, rekam ulang sebelum kirim
 * - Opus/WebM; fallback AAC/MP4 untuk Safari iOS
 * - mono, bitrate ~32 kbps (tes penempatan 24 kbps) — §14 bandwidth & ukuran simpan, batas durasi
 * - unggahan resumable (TUS) dengan retry otomatis; terputus → dilanjutkan tanpa merekam ulang
 */
const MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/aac"];

function pickMime(): { mime: string; ext: string } {
  if (typeof MediaRecorder === "undefined") return { mime: "", ext: "webm" };
  const m = MIME_CANDIDATES.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
  const base = m.split(";")[0] || "audio/webm";
  return { mime: m, ext: base === "audio/mp4" ? "m4a" : base === "audio/aac" ? "aac" : base === "audio/ogg" ? "ogg" : "webm" };
}

export type UploadedRecording = { path: string; mime: string; duration: number };

export function Recorder({
  bucket = "recitations",
  objectPath,
  maxSeconds,
  onUploaded,
  submitLabel = "Kirim setoran",
  bitrate = 32000,
  doneText = "Setoran terkirim. Pengajar akan mengoreksi dalam 48 jam, insya Allah.",
}: {
  bucket?: string;
  /** Path tanpa ekstensi; ekstensi ditentukan oleh format yang didukung browser. */
  objectPath: string;
  maxSeconds: number;
  onUploaded: (r: UploadedRecording) => Promise<string | void> | string | void;
  submitLabel?: string;
  /** Bitrate Opus/AAC (bps). Suara mengaji tetap jelas di 24 kbps mono (±180 KB/menit). */
  bitrate?: number;
  doneText?: string;
}) {
  const [phase, setPhase] = useState<"idle" | "checking" | "ready" | "recording" | "recorded" | "uploading" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [progress, setProgress] = useState(0);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const blobRef = useRef<Blob | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const fmt = useRef(pickMime());
  const uploadRef = useRef<tus.Upload | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const history = useRef<number[]>([]);
  const recordingRef = useRef(false);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    if (timer.current) clearInterval(timer.current);
    uploadRef.current?.abort();
  }, []);

  async function checkMic() {
    setError(null);
    setPhase("checking");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
      streamRef.current = stream;
      const ctx = new AudioContext();
      const an = ctx.createAnalyser();
      ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(an.fftSize);
      const tick = () => {
        if (!streamRef.current) return;
        an.getByteTimeDomainData(buf);
        let peak = 0;
        for (const b of buf) peak = Math.max(peak, Math.abs(b - 128));
        drawWave(peak / 128);
        requestAnimationFrame(tick);
      };
      tick();
      setPhase("ready");
    } catch {
      setPhase("idle");
      setError("Mikrofon tidak dapat diakses. Izinkan akses mikrofon di pengaturan browser, lalu coba lagi.");
    }
  }

  // Gelombang live: batang bergulir dari kanan; berwarna saat merekam
  function drawWave(level: number) {
    const c = canvasRef.current;
    if (!c) return;
    const h = history.current;
    h.push(level);
    if (h.length > 64) h.shift();
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth;
    const ht = c.clientHeight;
    if (c.width !== w * dpr) { c.width = w * dpr; c.height = ht * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, ht);
    const css = getComputedStyle(document.documentElement);
    ctx.fillStyle = (recordingRef.current ? css.getPropertyValue("--tajwid-red") : css.getPropertyValue("--brand")).trim() || "#1e5aa8";
    const bw = w / 64;
    h.forEach((v, i) => {
      const bh = Math.max(3, Math.min(1, v * 1.8) * ht);
      const x = w - (h.length - i) * bw;
      ctx.beginPath();
      ctx.roundRect(x + bw * 0.2, (ht - bh) / 2, bw * 0.6, bh, 2);
      ctx.fill();
    });
  }

  function start() {
    if (!streamRef.current) return;
    chunks.current = [];
    const rec = new MediaRecorder(streamRef.current, { mimeType: fmt.current.mime || undefined, audioBitsPerSecond: bitrate });
    rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    rec.onstop = () => {
      const blob = new Blob(chunks.current, { type: (fmt.current.mime || "audio/webm").split(";")[0] });
      blobRef.current = blob;
      setBlobUrl((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(blob); });
      setPhase("recorded");
    };
    recRef.current = rec;
    rec.start(1000);
    recordingRef.current = true;
    setElapsed(0);
    setPhase("recording");
    const t0 = Date.now();
    timer.current = setInterval(() => {
      const s = Math.floor((Date.now() - t0) / 1000);
      setElapsed(s);
      if (s >= maxSeconds) stop();
    }, 250);
  }

  function stop() {
    recordingRef.current = false;
    if (timer.current) clearInterval(timer.current);
    if (recRef.current?.state === "recording") recRef.current.stop();
  }

  async function upload() {
    const blob = blobRef.current;
    if (!blob) return;
    setError(null);
    setPhase("uploading");
    const sb = createClient();
    const { data } = await sb.auth.getSession();
    const token = data.session?.access_token;
    const path = `${objectPath}.${fmt.current.ext}`;
    const mime = blob.type || "audio/webm";
    const endpoint = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/upload/resumable`;

    await new Promise<void>((resolve, reject) => {
      const up = new tus.Upload(blob, {
        endpoint,
        retryDelays: [0, 1000, 3000, 5000, 10000, 20000, 30000, 60000],
        headers: { authorization: `Bearer ${token}`, "x-upsert": "true" },
        uploadDataDuringCreation: true,
        removeFingerprintOnSuccess: true,
        chunkSize: 6 * 1024 * 1024,
        metadata: { bucketName: bucket, objectName: path, contentType: mime, cacheControl: "3600" },
        onError: (e) => reject(e),
        onProgress: (sent, total) => setProgress(Math.round((sent / total) * 100)),
        onSuccess: () => resolve(),
      });
      uploadRef.current = up;
      // Lanjutkan unggahan sebelumnya bila ada (sinyal putus) — tanpa merekam ulang
      up.findPreviousUploads().then((prev) => {
        if (prev.length) up.resumeFromPreviousUpload(prev[0]);
        up.start();
      });
    }).then(
      async () => {
        const err = await onUploaded({ path, mime, duration: Math.max(1, elapsed) });
        if (typeof err === "string" && err) {
          setError(err);
          setPhase("recorded");
        } else {
          setPhase("done");
          streamRef.current?.getTracks().forEach((t) => t.stop());
        }
      },
      () => {
        setError("Unggahan terputus. Periksa koneksi lalu tekan Kirim lagi — rekaman tidak perlu diulang.");
        setPhase("recorded");
      },
    );
  }

  const mm = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  if (phase === "done") return <Notice tone="ok">{doneText}</Notice>;

  return (
    <div className="space-y-4 rounded-2xl border border-line bg-surface p-4">
      {error && <Notice tone="danger">{error}</Notice>}
      {typeof window !== "undefined" && typeof MediaRecorder === "undefined" && (
        <Notice tone="warn">Browser ini belum mendukung perekaman. Gunakan Chrome (Android) atau Safari iOS 14.3+.</Notice>
      )}
      {phase === "idle" && <Button onClick={checkMic} className="w-full"><IconMic /> Cek mikrofon</Button>}
      {phase === "checking" && <p className="text-sm text-muted">Meminta izin mikrofon…</p>}
      {(phase === "ready" || phase === "recording") && (
        <div className="space-y-3">
          <canvas ref={canvasRef} className="h-16 w-full rounded-xl bg-bg" aria-label={phase === "recording" ? "Sedang merekam, gelombang suara" : "Gelombang suara mikrofon"} role="img" />
          {phase === "ready" && <p className="text-center text-sm text-muted">Coba ucapkan sesuatu — gelombang bergerak berarti mikrofon siap.</p>}
          <div className="text-center text-3xl font-bold tabular-nums" aria-live="polite">{mm(elapsed)} <span className="text-base font-normal text-muted">/ {mm(maxSeconds)}</span></div>
          {phase === "ready" ? (
            <Button onClick={start} className="w-full">● Mulai rekam</Button>
          ) : (
            <Button onClick={stop} variant="danger" className="w-full">■ Selesai</Button>
          )}
        </div>
      )}
      {(phase === "recorded" || phase === "uploading") && blobUrl && (
        <div className="space-y-3">
          <audio src={blobUrl} controls className="w-full" />
          <p className="text-sm text-muted">Durasi {mm(elapsed)}. Dengarkan dulu — boleh rekam ulang sebelum dikirim.</p>
          {phase === "uploading" && (
            <div className="h-2 rounded-full bg-brand-soft"><div className="h-full rounded-full bg-brand" style={{ width: `${progress}%` }} /></div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setPhase("ready")} disabled={phase === "uploading"}>Rekam ulang</Button>
            <Button onClick={upload} disabled={phase === "uploading"}>{phase === "uploading" ? `Mengunggah ${progress}%` : submitLabel}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
