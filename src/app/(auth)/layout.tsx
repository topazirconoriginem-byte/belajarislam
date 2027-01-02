import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/icons";

const points = [
  ["Tahsin dan Agama Islam", "Bacaan Al-Qur'an, akidah, fiqh, akhlak, dan doa harian."],
  ["Kelompok kecil atau privat", "Kelompok maksimal 10 orang. Privat dengan pengajar sesama jenis."],
  ["Syarat lulus jelas", "Capaian tiap kelas diuji langsung bersama pengajar."],
] as const;

/** Split layout: panel brand di kiri (desktop), formulir di kanan. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <aside className="relative hidden overflow-hidden bg-deep p-10 text-deep-ink lg:flex lg:flex-col">
        <div className="khatam pointer-events-none absolute inset-0 opacity-60 [mask-image:linear-gradient(to_bottom,transparent,black)]" aria-hidden />
        <Link href="/" className="relative self-start" aria-label="ilmuone, beranda"><Logo size={40} tone="light" /></Link>
        <figure className="relative my-auto py-10">
          <p className="quran !text-left text-accent [--quran-scale:1.75]" lang="ar">وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا</p>
          <figcaption className="mt-3 max-w-md font-display text-2xl font-bold leading-snug">“Dan bacalah Al-Qur&apos;an itu dengan tartil.”<span className="mt-2 block font-sans text-sm font-normal text-deep-ink/80">QS Al-Muzzammil: 4</span></figcaption>
        </figure>
        <ul className="relative max-w-md divide-y divide-white/15 border-t border-white/15">
          {points.map(([t, b]) => <li key={t} className="py-3.5"><p className="font-semibold">{t}</p><p className="text-sm text-deep-ink/80">{b}</p></li>)}
        </ul>
      </aside>
      <div className="flex flex-col px-4 py-8 sm:px-8">
        <Link href="/" className="mb-8 self-start lg:hidden" aria-label="ilmuone, beranda"><Logo size={34} /></Link>
        <div className="mx-auto my-auto w-full max-w-md">
          <Suspense fallback={<div className="skeleton h-64 rounded-2xl" aria-hidden />}>{children}</Suspense>
        </div>
      </div>
    </div>
  );
}
