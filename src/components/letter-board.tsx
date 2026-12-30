"use client";
import { useState } from "react";
import { cx } from "./ui";

/** Contoh materi Tahsin Pemula 1 ("Fathah, kasrah, dhammah"). Huruf lepas, bukan potongan ayat. */
const HARAKAT = [
  { glyph: "بَ", name: "Fathah", read: "ba" },
  { glyph: "بِ", name: "Kasrah", read: "bi" },
  { glyph: "بُ", name: "Dhammah", read: "bu" },
] as const;

/** Papan huruf di hero beranda: satu huruf, tiga harakat. Pengunjung mencicipi isi pelajaran, bukan melihat hiasan. */
export function LetterBoard({ className }: { className?: string }) {
  const [at, setAt] = useState(0);
  const now = HARAKAT[at];
  return (
    <section aria-label="Contoh materi Tahsin Pemula 1" className={cx("arch relative bg-deep text-deep-ink", className)}>
      <div className="khatam absolute inset-0 opacity-60" aria-hidden />
      <div className="relative flex flex-col items-center px-6 pb-8 pt-20 sm:px-10 sm:pb-10 sm:pt-24">
        <p lang="ar" dir="rtl" className="font-[family-name:var(--font-naskh)] text-[8.5rem] leading-[1.6] sm:text-[11rem]">{now.glyph}</p>
        <p aria-live="polite" className="text-lg text-deep-ink/80">{now.name}, dibaca <b className="font-display text-2xl font-extrabold text-accent">{now.read}</b></p>
        <div role="group" aria-label="Pilih harakat" dir="rtl" className="mt-6 grid w-full max-w-xs grid-cols-3 gap-2">
          {HARAKAT.map((h, i) => (
            <button key={h.name} type="button" aria-pressed={i === at} aria-label={`${h.name}, dibaca ${h.read}`} onClick={() => setAt(i)}
              className={cx("grid h-16 place-items-center rounded-lg border font-[family-name:var(--font-naskh)] text-3xl transition-colors",
                i === at ? "border-white bg-white text-brand dark:text-cta-ink" : "border-white/25 hover:border-white/60 hover:bg-white/10")}>
              <span lang="ar">{h.glyph}</span>
            </button>
          ))}
        </div>
        <p className="mt-5 text-center text-sm text-deep-ink/80">Satu huruf, tiga bunyi. Contoh materi Tahsin Pemula 1.</p>
      </div>
    </section>
  );
}
