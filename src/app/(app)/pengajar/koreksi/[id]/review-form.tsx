"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AnnotatedPlayer, type Annotation } from "@/components/annotated-player";
import { Recorder } from "@/components/recorder";
import { Button, Card, inputClass, Notice } from "@/components/ui";
import { reviewSubmission } from "../../actions";

type Comp = { id: string; name: string; description?: string | null; descriptors: Record<string, string>; required: boolean; min_score: number };
type Draft = Annotation & { audio_path?: string };

const SCALE = ["", "Belum", "Berkembang", "Cakap", "Mahir"];

export function ReviewForm({ submissionId, reviewerId, audioSrc, competencies, isExam, disabled }: {
  submissionId: string; reviewerId: string; audioSrc: string; competencies: Comp[]; isExam: boolean; disabled: boolean;
}) {
  const router = useRouter();
  const [scores, setScores] = useState<Record<string, number>>({});
  const [anns, setAnns] = useState<Draft[]>([]);
  const [summary, setSummary] = useState("");
  const [recordingAt, setRecordingAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const missingRequired = isExam && competencies.some((c) => c.required && !scores[c.id]);

  async function submit(outcome: "accepted" | "needs_redo") {
    setBusy(true);
    setError(null);
    const err = await reviewSubmission({
      submissionId, outcome, summary, scores,
      annotations: anns.map((a) => ({ timestamp_ms: a.timestamp_ms, comment: a.comment ?? undefined, audio_path: a.audio_path })),
    });
    setBusy(false);
    if (err) return setError(err);
    router.push("/pengajar");
  }

  if (disabled) return <Notice>Setoran ini sudah dinilai.</Notice>;

  return (
    <div className="space-y-4">
      <AnnotatedPlayer src={audioSrc} annotations={anns} onAddAt={(ms) => setAnns((a) => [...a, { timestamp_ms: ms, comment: "" }].sort((x, y) => x.timestamp_ms - y.timestamp_ms))} />
      {anns.length > 0 && (
        <Card className="space-y-3">
          <h2 className="font-semibold">Komentar bertanda waktu</h2>
          {anns.map((a, i) => (
            <div key={i} className="space-y-2 rounded-xl border border-line p-3">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm">{Math.floor(a.timestamp_ms / 60000)}:{String(Math.floor((a.timestamp_ms % 60000) / 1000)).padStart(2, "0")}</span>
                <input value={a.comment ?? ""} onChange={(e) => setAnns((all) => all.map((x, j) => (j === i ? { ...x, comment: e.target.value } : x)))} placeholder="Mis. ghunnah kurang 2 harakat" className={inputClass} />
                <button className="text-sm text-danger" onClick={() => setAnns((all) => all.filter((_, j) => j !== i))} aria-label="Hapus komentar">✕</button>
              </div>
              {a.audio_path ? <p className="text-xs text-ok">✓ Contoh audio terlampir</p> : recordingAt === i ? (
                <Recorder bucket="review-audio" objectPath={`${reviewerId}/${submissionId}-${a.timestamp_ms}`} maxSeconds={60} submitLabel="Lampirkan contoh"
                  onUploaded={(r) => { setAnns((all) => all.map((x, j) => (j === i ? { ...x, audio_path: r.path } : x))); setRecordingAt(null); }} />
              ) : <button className="text-sm text-brand underline" onClick={() => setRecordingAt(i)}>+ Rekam contoh bacaan benar</button>}
            </div>
          ))}
        </Card>
      )}
      <Card className="space-y-3">
        <h2 className="font-semibold">Rubrik {isExam && <span className="text-sm font-normal text-muted">— ujian: semua kompetensi wajib harus dinilai</span>}</h2>
        {competencies.map((c) => (
          <fieldset key={c.id}>
            <legend className="text-sm font-medium">{c.name}{c.required && <span className="text-muted"> · wajib ≥{c.min_score}</span>}</legend>
            {c.description && <p className="text-xs text-muted">{c.description}</p>}
            <div className="mt-1 grid grid-cols-4 gap-1">
              {[1, 2, 3, 4].map((n) => (
                <button key={n} type="button" title={c.descriptors?.[n] ?? SCALE[n]} onClick={() => setScores((s) => ({ ...s, [c.id]: n }))}
                  className={`min-h-11 rounded-lg border text-xs ${scores[c.id] === n ? "border-brand bg-brand text-brand-ink" : "border-line"}`}>{n} · {SCALE[n]}</button>
              ))}
            </div>
          </fieldset>
        ))}
        <textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={3} placeholder="Ringkasan & saran perbaikan" className={`${inputClass} py-2`} />
        {error && <Notice tone="danger">{error}</Notice>}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" disabled={busy || missingRequired} onClick={() => submit("needs_redo")}>Perlu Ulang</Button>
          <Button disabled={busy || missingRequired} onClick={() => submit("accepted")}>Diterima</Button>
        </div>
      </Card>
    </div>
  );
}
