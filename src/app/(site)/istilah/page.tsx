import type { Metadata } from "next";
import { FAMILY_ENABLED } from "@/lib/features";
import { GLOSSARY } from "@/lib/glossary";
import { TrialCta } from "@/components/trial-cta";

export const metadata: Metadata = { title: "Kamus istilah" };

export default function IstilahPage() {
  // Rubrik sedang diperbarui dan setoran rekaman belum aktif: jangan tampil di publik
  const entries = Object.entries(GLOSSARY).filter(([k]) => !["rubrik", "setoran"].includes(k) && (FAMILY_ENABLED || k !== "wali")).sort(([, a], [, b]) => a.term.localeCompare(b.term, "id"));
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
      <h1 className="text-4xl font-bold">Kamus istilah</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">Istilah yang sering kamu temui selama belajar di ilmuone, dijelaskan dengan bahasa sehari-hari.</p>
        </div>
        <TrialCta />
      </div>
      <dl className="mt-8 grid gap-x-10 border-t border-line lg:grid-cols-2">
        {entries.map(([key, e]) => (
          <div key={key} id={key} className="grid gap-1 border-b border-line py-4 sm:grid-cols-[170px_1fr] sm:gap-6">
            <dt className="flex items-baseline justify-between gap-3 sm:block">
              <span className="font-display text-xl font-bold">{e.term}</span>
              {"ar" in e && e.ar && <span className="block font-[family-name:var(--font-quran)] text-xl text-brand" lang="ar" dir="rtl">{e.ar}</span>}
            </dt>
            <dd className="text-muted">{e.meaning}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
