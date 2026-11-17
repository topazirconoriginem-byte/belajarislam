"use client";
import { useRef, useState } from "react";
import { markLesson, submitQuiz } from "../../actions";
import { Button, Card, Notice } from "@/components/ui";

/** FR-LRN-02/03/08: pemutar dengan kecepatan, A-B repeat, selesai otomatis ≥90%. */
export function LessonMedia({ lessonId, kind, src }: { lessonId: string; kind: string; src: string }) {
  const ref = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const [rate, setRate] = useState(1);
  const [a, setA] = useState<number | null>(null);
  const [b, setB] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const reported = useRef(0);

  function onTime() {
    const el = ref.current;
    if (!el || !el.duration) return;
    if (a != null && b != null && el.currentTime >= b) el.currentTime = a;
    const pct = (el.currentTime / el.duration) * 100;
    if (pct - reported.current >= 15 || (pct >= 90 && !done)) {
      reported.current = pct;
      markLesson(lessonId, Math.round(pct), false).then((r) => "done" in r && r.done && setDone(true));
    }
  }

  const Tag = kind === "video" ? "video" : "audio";
  return (
    <Card className="space-y-3">
      <Tag ref={ref} src={src} controls preload="metadata" playsInline onTimeUpdate={onTime} className="w-full rounded-xl" />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>Kecepatan:</span>
        {[0.75, 1, 1.25].map((r) => (
          <button key={r} onClick={() => { setRate(r); if (ref.current) ref.current.playbackRate = r; }} className={`rounded-lg px-2 py-1 ${rate === r ? "bg-brand text-brand-ink" : "bg-brand-soft"}`}>{r}×</button>
        ))}
        <span className="ml-2">Ulang A-B:</span>
        <button className="rounded-lg bg-brand-soft px-2 py-1" onClick={() => setA(ref.current?.currentTime ?? 0)}>A{a != null && ` ${a.toFixed(0)}s`}</button>
        <button className="rounded-lg bg-brand-soft px-2 py-1" onClick={() => setB(ref.current?.currentTime ?? 0)}>B{b != null && ` ${b.toFixed(0)}s`}</button>
        {(a != null || b != null) && <button className="text-muted underline" onClick={() => { setA(null); setB(null); }}>reset</button>}
      </div>
      {done && <Notice tone="ok">Materi selesai ✓</Notice>}
    </Card>
  );
}

export function MarkReadButton({ lessonId }: { lessonId: string }) {
  const [done, setDone] = useState(false);
  return done ? <Notice tone="ok">Ditandai selesai ✓</Notice> : (
    <Button onClick={() => markLesson(lessonId, null, true).then(() => setDone(true))}>Tandai selesai dibaca</Button>
  );
}

type Q = { id: string; kind: string; prompt: string; prompt_ar: string | null; options: { id: string; text: string }[] };

/** FR-ASM-01: kuis dinilai di server; kunci jawaban tidak pernah dikirim ke browser. */
export function QuizRunner({ quizId, lessonId, questions }: { quizId: string; lessonId: string; questions: Q[] }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ score_pct: number; passed: boolean; results: Record<string, { correct: boolean; explanation: string | null }> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function submit() {
    const r = await submitQuiz(quizId, answers, lessonId);
    if ("error" in r && r.error) return setError(r.error);
    if ("result" in r && r.result) setResult(r.result);
  }
  return (
    <div className="space-y-4">
      {questions.map((q, i) => (
        <Card key={q.id}>
          <p className="font-medium">{i + 1}. {q.prompt}</p>
          {q.prompt_ar && <p className="quran mt-2" lang="ar">{q.prompt_ar}</p>}
          <div className="mt-2 grid gap-2">
            {q.options.map((o) => (
              <label key={o.id} className="flex min-h-11 items-center gap-2 rounded-xl border border-line px-3">
                <input type="radio" name={q.id} value={o.id} disabled={!!result} onChange={() => setAnswers((s) => ({ ...s, [q.id]: o.id }))} /> {o.text}
              </label>
            ))}
          </div>
          {result && <p className={`mt-2 text-sm ${result.results[q.id]?.correct ? "text-ok" : "text-danger"}`}>{result.results[q.id]?.correct ? "Benar" : "Belum tepat"}{result.results[q.id]?.explanation && ` — ${result.results[q.id].explanation}`}</p>}
        </Card>
      ))}
      {error && <Notice tone="danger">{error}</Notice>}
      {result ? <Notice tone={result.passed ? "ok" : "warn"}>Skor {result.score_pct}% — {result.passed ? "lulus" : "coba ulangi materinya"}</Notice>
        : <Button onClick={submit} disabled={Object.keys(answers).length < questions.length}>Kirim jawaban</Button>}
    </div>
  );
}
