import Link from "next/link";
import { Suspense } from "react";
import { IconLock, IconMushaf, IconUser, Logo } from "@/components/icons";

const points = [
  [IconMushaf, "Tahsin & Agama Islam", "Bacaan Al-Qur'an, akidah, fiqh, hafalan, dan doa harian."],
  [IconUser, "Pengajar sesama jenis", "Privat atau kelompok kecil maks. 10 orang."],
  [IconLock, "Rekamanmu privat", "Hanya didengar pengajarmu, bukan teman sekelas."],
] as const;

/** Split layout: panel brand di kiri (desktop), formulir di kanan. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <aside className="relative hidden overflow-hidden bg-deep p-10 text-deep-ink lg:flex lg:flex-col">
        <div className="khatam pointer-events-none absolute inset-0 opacity-70 [mask-image:linear-gradient(to_bottom,transparent,black)]" aria-hidden />
        <Link href="/" className="relative" aria-label="Nahwa, beranda"><Logo size={40} tagline tone="light" /></Link>
        <div className="relative my-auto max-w-md">
          <h2 className="text-4xl font-extrabold leading-tight">Belajar ngaji & dasar agama, dari nol, tanpa malu.</h2>
          <ul className="mt-8 space-y-4">
            {points.map(([I, t, b]) => (
              <li key={t} className="flex gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cta text-cta-ink"><I size={22} /></span>
                <div><p className="font-bold">{t}</p><p className="text-sm opacity-80">{b}</p></div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative quran !text-left text-2xl text-cta" lang="ar">وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا</p>
      </aside>
      <div className="flex flex-col px-4 py-8 sm:px-8">
        <Link href="/" className="mb-8 lg:hidden" aria-label="Nahwa, beranda"><Logo size={36} tagline /></Link>
        <div className="mx-auto my-auto w-full max-w-md">
          <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-brand-soft" />}>{children}</Suspense>
        </div>
      </div>
    </div>
  );
}
