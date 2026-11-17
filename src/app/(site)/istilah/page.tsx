import type { Metadata } from "next";
import { GLOSSARY } from "@/lib/glossary";

export const metadata: Metadata = { title: "Kamus istilah" };

export default function IstilahPage() {
  const entries = Object.entries(GLOSSARY).sort(([, a], [, b]) => a.term.localeCompare(b.term, "id"));
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-4xl font-bold">Kamus istilah</h1>
      <p className="mt-3 text-lg text-muted">Istilah yang sering kamu temui selama belajar di Nahwa, dijelaskan dengan bahasa sehari-hari.</p>
      <dl className="mt-8 divide-y divide-line border-y border-line">
        {entries.map(([key, e]) => (
          <div key={key} id={key} className="grid gap-1 py-4 sm:grid-cols-[200px_1fr] sm:gap-6">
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
