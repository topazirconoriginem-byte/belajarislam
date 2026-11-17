"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { GLOSSARY, type GlossaryKey } from "@/lib/glossary";

/**
 * Istilah dengan penjelasan: teks bergaris titik; ketuk/fokus untuk melihat arti.
 * Contoh: <Term k="musyrif">musyrif</Term>
 */
export function Term({ k, children }: { k: GlossaryKey; children?: ReactNode }) {
  const e = GLOSSARY[k];
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (ev: MouseEvent | KeyboardEvent) => {
      if (ev instanceof KeyboardEvent ? ev.key === "Escape" : !ref.current?.contains(ev.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);

  return (
    <span ref={ref} className="relative inline-block" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" aria-describedby={open ? id : undefined} aria-expanded={open} onClick={() => setOpen((o) => !o)}
        onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        className="cursor-help underline decoration-accent decoration-dotted decoration-2 underline-offset-4">
        {children ?? e.term}
      </button>
      {open && (
        <span role="tooltip" id={id}
          className="absolute bottom-full left-1/2 z-40 mb-2 w-64 -translate-x-1/2 rounded-2xl border border-line bg-surface p-3 text-left text-sm font-normal normal-case leading-snug text-ink shadow-[0_20px_40px_-20px_rgba(20,33,61,.5)] animate-[pop_.18s_ease-out_both]">
          <span className="flex items-baseline justify-between gap-2">
            <b className="font-display text-base">{e.term}</b>
            {"ar" in e && e.ar && <span className="font-[family-name:var(--font-quran)] text-lg text-brand" lang="ar" dir="rtl">{e.ar}</span>}
          </span>
          <span className="mt-1 block text-muted">{e.meaning}</span>
        </span>
      )}
    </span>
  );
}
