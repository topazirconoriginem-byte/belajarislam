"use client";
import Link from "next/link";
import { useState } from "react";
import { FAMILY_ENABLED } from "@/lib/features";
import { buttonClass, cx } from "./ui";

export type QuizLevel = { number: number; title: string; focus: string | null };

type Who = "adult" | "minor" | "child";
type When = "pagi" | "malam" | "akhir_pekan" | "fleksibel";

const WHO: { v: Who; label: string; hint: string }[] = [
  { v: "adult", label: "Saya sendiri", hint: "18 tahun ke atas" },
  { v: "minor", label: "Remaja saya", hint: "13–17 tahun, akun bersama wali" },
  { v: "child", label: "Anak saya", hint: "3–6 tahun, didampingi orang tua" },
];
/** `lvl` = urutan kelas Tahsin dewasa: 0–1 Pemula 1–2, 2–3 Menengah 1–2, 4–5 Akhir 1–2. */
const READ: { lvl: number; label: string }[] = [
  { lvl: 0, label: "Belum kenal huruf hijaiyah" },
  { lvl: 1, label: "Kenal huruf, masih terbata-bata" },
  { lvl: 2, label: "Sudah lancar, tajwid belum rapi" },
  { lvl: 4, label: "Tajwid dasar sudah rapi, ingin mendalami" },
];
const WHEN: { v: When; label: string }[] = [
  { v: "pagi", label: "Pagi" },
  { v: "malam", label: "Malam" },
  { v: "akhir_pekan", label: "Akhir pekan" },
  { v: "fleksibel", label: "Tidak tentu" },
];

/** Tanpa layanan keluarga, pertanyaan "untuk siapa?" dilewati. */
const FIRST: Who | null = FAMILY_ENABLED ? null : "adult";

/**
 * Hook beranda: kuis 2–3 ketukan → perkiraan level + saran format. Hanya state lokal
 * (tidak menyimpan/mengirim data). Tes penempatan tetap yang memastikan level.
 */
export function HeroQuiz({ levels }: { levels: QuizLevel[] }) {
  const [who, setWho] = useState<Who | null>(FIRST);
  const [lvl, setLvl] = useState<number | null>(null);
  const [when, setWhen] = useState<When | null>(null);

  const step = who == null ? 0 : who !== "child" && lvl == null ? 1 : when == null ? 2 : 3;
  const total = who === "child" || !FAMILY_ENABLED ? 2 : 3;
  const answered = (who && FAMILY_ENABLED ? 1 : 0) + (lvl != null ? 1 : 0) + (when ? 1 : 0);
  const shown = Math.min(answered + 1, total);
  const back = () => {
    if (step === 3) setWhen(null);
    else if (step === 2 && who === "child") setWho(null);
    else if (step === 2) setLvl(null);
    else setWho(null);
  };

  return (
    <div className="rounded-3xl border border-line bg-surface p-5 text-ink shadow-lg sm:p-7">
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
          {step < 3 ? <>Cari titik mulaimu · {shown}/{total}</> : "Rekomendasi untukmu"}
        </p>
        {step > (FAMILY_ENABLED ? 0 : 1) && <button type="button" onClick={back} className="min-h-10 rounded-lg px-3 text-sm font-semibold text-brand hover:bg-brand-soft">← Kembali</button>}
      </div>
      <div className="mb-5 flex gap-1.5" aria-hidden>
        {Array.from({ length: total }).map((_, i) => (
          <span key={i} className={cx("h-1.5 flex-1 rounded-full transition-colors", i < answered ? "bg-brand" : "bg-brand-soft")} />
        ))}
      </div>

      <div aria-live="polite">
        {step === 0 && (
          <Question legend="Belajar ngaji untuk siapa?">
            {WHO.map((o) => <Option key={o.v} onClick={() => setWho(o.v)} label={o.label} hint={o.hint} />)}
          </Question>
        )}
        {step === 1 && (
          <Question legend={who === "minor" ? "Bacaan Al-Qur'an remaja Anda sekarang?" : "Bacaan Al-Qur'anmu sekarang?"}>
            {READ.map((o) => <Option key={o.label} onClick={() => setLvl(o.lvl)} label={o.label} />)}
          </Question>
        )}
        {step === 2 && (
          <Question legend={who === "adult" ? "Kapan biasanya kamu sempat?" : "Kapan biasanya sempat belajar?"}>
            <div className="grid grid-cols-2 gap-2">
              {WHEN.map((o) => <Option key={o.v} onClick={() => setWhen(o.v)} label={o.label} compact />)}
            </div>
          </Question>
        )}
        {step === 3 && who && when && <Result who={who} lvl={lvl ?? 0} when={when} levels={levels} />}
      </div>
    </div>
  );
}

function Question({ legend, children }: { legend: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-3 font-display text-xl font-bold sm:text-2xl">{legend}</legend>
      <div className="grid gap-2">{children}</div>
    </fieldset>
  );
}

function Option({ label, hint, onClick, compact }: { label: string; hint?: string; onClick: () => void; compact?: boolean }) {
  return (
    <button type="button" onClick={onClick}
      className={cx("group flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-line bg-bg px-4 text-left transition-colors duration-200 hover:border-brand hover:bg-brand-soft", compact ? "py-2.5" : "py-3")}>
      <span><span className="block font-semibold">{label}</span>{hint && <span className="block text-sm text-muted">{hint}</span>}</span>
      <span className="text-muted transition group-hover:translate-x-0.5 group-hover:text-brand" aria-hidden>→</span>
    </button>
  );
}

function Result({ who, lvl, when, levels }: { who: Who; lvl: number; when: When; levels: QuizLevel[] }) {
  const privat = when === "fleksibel";
  const waktu = privat ? "" : `&waktu=${when}`;
  if (who === "child") {
    return (
      <div className="space-y-4">
        <div>
          <p className="text-sm text-muted">Untuk si kecil, mulai dari</p>
          <p className="font-display text-2xl font-bold leading-tight">Tahsin Anak & PAI Anak</p>
          <p className="mt-1 text-sm text-muted">Mengenal huruf hijaiyah lewat lagu, gambar & permainan — {privat ? "privat di jam yang Anda pilih" : "kelas kecil sesama usia"}.</p>
        </div>
        <Link href="/daftar?sebagai=wali" className={buttonClass("cta", "w-full")}>Daftar sebagai orang tua →</Link>
        <Link href={`/program?segmen=child${privat ? "&format=privat" : waktu}`} className="block text-center text-sm font-semibold text-brand hover:underline">Lihat kelas anak</Link>
      </div>
    );
  }
  const L = levels[lvl];
  const seg = who === "minor" ? "minor" : "adult";
  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm text-muted">{who === "minor" ? "Remaja Anda" : "Kamu"} cocok mulai di</p>
        <p className="font-display text-2xl font-bold leading-tight">{L?.title ?? "Tahsin Dewasa"}</p>
        {L?.focus && <p className="mt-1 text-sm text-muted">Fokus: {L.focus}.</p>}
        <p className="mt-3 inline-flex rounded-lg bg-sand px-3 py-1.5 text-sm font-semibold text-ink">
          Saran: {privat ? "Privat 1-on-1 — jadwal fleksibel" : `Kelas kelompok ${WHEN.find((w) => w.v === when)?.label.toLowerCase()}`}
        </p>
      </div>
      <Link href={who === "minor" ? "/daftar?sebagai=wali" : "/daftar"} className={buttonClass("cta", "w-full")}>
        {who === "minor" ? "Daftar sebagai wali →" : "Mulai tes penempatan gratis →"}
      </Link>
      <Link href={`/program?segmen=${seg}${privat ? "&format=privat" : waktu}`} className="block text-center text-sm font-semibold text-brand hover:underline">Lihat {privat ? "paket privat" : "kelas"} yang cocok</Link>
      <p className="text-center text-xs text-muted">Perkiraan awal — tes penempatan 10 menit yang memastikan levelmu.</p>
    </div>
  );
}
