"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Recorder } from "@/components/recorder";
import { LogoMark } from "@/components/icons";
import { buttonClass, cx, Notice } from "@/components/ui";
import { beginPlacement, finishPlacement, savePlacementIntake, savePlacementRecording } from "../actions";

/**
 * Tes penempatan percakapan (feedback 10 Des 2026): platform "ngobrol" dulu (pengalaman, tujuan, waktu),
 * lalu peserta membacakan Surat Al-Fatihah langsung di web. Rekaman mono 24 kbps, disimpan sementara
 * (retensi `placement.audio_retention_days`), dinilai pengajar → rekomendasi level & kelas.
 */
type Intake = Record<string, string>;
type Ayah = { ayah: number; text: string };
export type PlacementResult = { level: string; notes: string | null; classId: string | null; classTitle: string | null; format: string | null };

const QUESTIONS: { key: string; ask: (name: string) => string; options: string[]; reply: (a: string) => string }[] = [
  {
    key: "pengalaman",
    ask: () => "Sebelumnya, sudah pernah belajar mengaji?",
    options: ["Belum pernah, mulai dari nol", "Pernah, masih terbata-bata", "Sudah lancar, ingin memperbaiki tajwid"],
    reply: (a) => a.startsWith("Belum") ? "Tidak apa-apa — semua orang mulai dari huruf pertama. Di sini kamu belajar tanpa malu." : "Masya Allah, bagus. Kita cari titik yang pas supaya belajarnya tidak terlalu mudah atau terlalu sulit.",
  },
  {
    key: "tujuan",
    ask: () => "Apa yang paling ingin kamu capai?",
    options: ["Bisa membaca Al-Qur'an", "Memperbaiki bacaan (tahsin & tajwid)", "Menambah hafalan", "Memahami dasar agama"],
    reply: () => "Baik, kami catat supaya pengajar tahu arah belajarmu.",
  },
  {
    key: "waktu",
    ask: () => "Kapan waktu belajar yang paling pas untukmu?",
    options: ["Pagi", "Siang / sore", "Malam", "Akhir pekan"],
    reply: () => "Siap. Jadwal kelas yang direkomendasikan akan menyesuaikan.",
  },
];

function Bot({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-end gap-2.5 [animation:fadeUp_.3s_ease-out]">
      <LogoMark size={32} className="shrink-0 rounded-lg" />
      <div className="max-w-[85%] rounded-2xl rounded-bl-md border border-line bg-surface px-4 py-3 text-ink shadow-sm">{children}</div>
    </div>
  );
}
function Me({ children }: { children: ReactNode }) {
  return <div className="flex justify-end"><div className="max-w-[85%] rounded-2xl rounded-br-md bg-brand px-4 py-2.5 font-medium text-brand-ink">{children}</div></div>;
}
function Choices({ options, onPick, disabled }: { options: string[]; onPick: (o: string) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap justify-end gap-2 pl-10">
      {options.map((o) => (
        <button key={o} type="button" disabled={disabled} onClick={() => onPick(o)}
          className="min-h-11 rounded-full border border-brand/40 bg-surface px-4 text-sm font-semibold text-brand transition-colors hover:bg-brand-soft disabled:opacity-50">{o}</button>
      ))}
    </div>
  );
}

export function PlacementChat({
  firstName, programId, test, passageId, userId, ayat, sourceLabel, result, retentionDays, err,
}: {
  firstName: string;
  programId: string | null;
  test: { id: string; status: string; intake: Intake | null; recorded: boolean } | null;
  passageId: string | null;
  userId: string;
  ayat: Ayah[];
  sourceLabel: string | null;
  result: PlacementResult | null;
  retentionDays: number;
  err?: string;
}) {
  const router = useRouter();
  const [testId, setTestId] = useState(test?.status === "in_progress" ? test.id : null);
  const [answers, setAnswers] = useState<Intake>(test?.status === "in_progress" ? test.intake ?? {} : {});
  const [error, setError] = useState<string | null>(err ?? null);
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);

  const answered = QUESTIONS.filter((q) => answers[q.key]);
  const nextQ = testId ? QUESTIONS.find((q) => !answers[q.key]) : undefined;
  const readyToRecord = !!testId && !nextQ && !sent;
  const beginner = (answers.pengalaman ?? "").startsWith("Belum");

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [answered.length, testId, sent]);

  function begin() {
    if (!programId) return;
    setError(null);
    start(async () => {
      const r = await beginPlacement(programId);
      if (r.error) setError(r.error);
      else if (r.id) setTestId(r.id);
    });
  }

  function pick(key: string, value: string) {
    if (!testId) return;
    const next = { ...answers, [key]: value };
    setAnswers(next);
    start(async () => {
      const e = await savePlacementIntake(testId, next);
      if (e) setError(e);
    });
  }

  // —— Sudah dikirim / sudah dinilai: ringkasan percakapan ——
  if (!testId && test && test.status !== "in_progress") {
    const intake = test.intake ?? {};
    return (
      <div className="space-y-4">
        <Bot>Assalamu&apos;alaikum, {firstName}! Ini ringkasan tes penempatanmu.</Bot>
        {QUESTIONS.filter((q) => intake[q.key]).map((q) => (
          <div key={q.key} className="space-y-2"><Bot>{q.ask(firstName)}</Bot><Me>{intake[q.key]}</Me></div>
        ))}
        {test.recorded && <Me>🎙️ Rekaman Surat Al-Fatihah terkirim</Me>}
        {test.status === "submitted" && (
          <Bot>
            <p className="font-semibold">Jazakallahu khairan! Bacaanmu sedang didengarkan pengajar.</p>
            <p className="mt-1 text-sm text-muted">Rekomendasi kelas dikirim dalam 48 jam lewat email/WhatsApp. Rekamanmu disimpan sementara, maksimal {retentionDays} hari, lalu dihapus otomatis.</p>
          </Bot>
        )}
        {test.status === "scored" && result && (
          <Bot>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Rekomendasi pengajar</p>
            <p className="mt-1 text-lg font-bold">{result.level}</p>
            {result.notes && <p className="mt-1 text-sm text-ink-2">“{result.notes}”</p>}
            {result.classTitle ? <p className="mt-2 text-sm">Kelas yang disarankan: <b>{result.classTitle}</b></p>
              : result.format === "private" ? <p className="mt-2 text-sm">Disarankan mulai dari <b>kelas privat 1-on-1</b>.</p> : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href={result.classId ? `/kelas/${result.classId}` : result.format === "private" ? "/program?format=privat" : "/program"} className={buttonClass("cta")}>
                {result.classId ? "Lihat kelas rekomendasi" : "Pilih kelas"} →
              </Link>
            </div>
            <p className="mt-2 text-xs text-muted">Kamu juga boleh memilih satu tingkat di bawahnya.</p>
          </Bot>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4" aria-live="polite">
      {error && <Notice tone="danger">{error}</Notice>}
      <Bot>
        <p className="font-semibold">Assalamu&apos;alaikum, {firstName}! 👋</p>
        <p className="mt-1">Aku akan menemanimu menemukan titik mulai belajar. Cukup ngobrol sebentar lalu bacakan <b>Surat Al-Fatihah</b> — sekitar 5 menit, tanpa malu.</p>
      </Bot>
      {!testId && (
        <div className="flex justify-end pl-10">
          <button type="button" onClick={begin} disabled={pending || !programId} className={buttonClass("cta", "min-h-11")}>{pending ? "Menyiapkan…" : "Bismillah, mulai"}</button>
        </div>
      )}
      {testId && <Me>Bismillah, mulai</Me>}

      {answered.map((q) => (
        <div key={q.key} className="space-y-3">
          <Bot>{q.ask(firstName)}</Bot>
          <Me>{answers[q.key]}</Me>
          <Bot>{q.reply(answers[q.key])}</Bot>
        </div>
      ))}

      {nextQ && (
        <div className="space-y-3">
          <Bot>{nextQ.ask(firstName)}</Bot>
          <Choices options={nextQ.options} onPick={(o) => pick(nextQ.key, o)} disabled={pending} />
        </div>
      )}

      {readyToRecord && passageId && (
        <div className="space-y-3">
          <Bot>
            {beginner ? (
              <p>Sekarang bacakan <b>Surat Al-Fatihah</b> sebisanya — dari hafalan pun boleh. Kalau belum bisa sama sekali, sebutkan saja huruf hijaiyah yang kamu kenal. Pengajar justru perlu tahu titik mulaimu.</p>
            ) : (
              <p>Sekarang bacakan <b>Surat Al-Fatihah</b> ayat 1–7 dengan tenang, seperti biasa kamu membaca. Tidak perlu sempurna.</p>
            )}
            <p className="mt-1 text-xs text-muted">Tekan Cek mikrofon → Rekam. Kamu bisa memutar ulang dan merekam ulang sebelum mengirim.</p>
          </Bot>
          {ayat.length > 0 ? (
            <div className="ml-10 rounded-2xl border border-line bg-sand p-4">
              <p className="quran text-ink" lang="ar">{ayat.map((a) => `${a.text} ﴿${a.ayah.toLocaleString("ar-EG")}﴾`).join(" ")}</p>
              {sourceLabel && <p className="mt-2 text-xs font-medium text-muted">QS Al-Fatihah: 1–7 · {sourceLabel}</p>}
            </div>
          ) : (
            <p className="ml-10 text-sm text-muted">Buka mushafmu di Surat Al-Fatihah (surat pertama), atau baca dari hafalan.</p>
          )}
          <div className="ml-10">
            <Recorder
              objectPath={`${userId}/placement/${testId}-${passageId}`}
              maxSeconds={180}
              bitrate={24000}
              submitLabel="Kirim bacaan"
              doneText="Bacaan terkirim."
              onUploaded={async (r) => {
                const e = await savePlacementRecording(testId!, passageId, r.path, r.duration);
                if (e) return e;
                const e2 = await finishPlacement(testId!);
                if (e2) return e2;
                setSent(true);
              }}
            />
          </div>
        </div>
      )}

      {sent && (
        <>
          <Me>🎙️ Rekaman Surat Al-Fatihah terkirim</Me>
          <Bot>
            <p className="font-semibold">Jazakallahu khairan, {firstName}!</p>
            <p className="mt-1 text-sm">Pengajar akan mendengarkan bacaanmu dan mengirim <b>rekomendasi kelas</b> dalam 48 jam lewat email/WhatsApp.</p>
            <p className="mt-1 text-xs text-muted">Rekamanmu hanya didengar pengajar, disimpan sementara maksimal {retentionDays} hari, lalu dihapus otomatis.</p>
            <button type="button" onClick={() => router.push("/belajar")} className={cx(buttonClass("secondary"), "mt-3")}>Kembali ke beranda</button>
          </Bot>
        </>
      )}
      <div ref={endRef} />
    </div>
  );
}
