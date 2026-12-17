import Link from "next/link";
import { Suspense } from "react";
import { IconLock, IconMushaf, IconUser, Logo } from "@/components/icons";
import { LearnerFemale, LearnerMale } from "@/components/illustrations";

const points = [
  [IconMushaf, "Tahsin & Agama Islam", "Bacaan Al-Qur'an, akidah, fiqh, akhlak, dan doa harian."],
  [IconUser, "Pengajar sesama jenis", "Privat atau kelompok kecil maks. 10 orang."],
  [IconLock, "Syarat lulus jelas", "Capaian tiap kelas diuji langsung bersama pengajar."],
] as const;

/** Split layout: panel brand di kiri (desktop), formulir di kanan. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <aside className="relative hidden overflow-hidden bg-deep p-10 text-deep-ink lg:flex lg:flex-col">
        <div className="khatam pointer-events-none absolute inset-0 opacity-60 [mask-image:linear-gradient(to_bottom,transparent,black)]" aria-hidden />
        <Link href="/" className="relative self-start" aria-label="ilmuone, beranda"><Logo size={40} tone="light" /></Link>
        <div className="relative my-auto max-w-md">
          <h2 className="text-4xl font-extrabold leading-tight">Belajar Al-Qur&apos;an dan Islam, lebih mudah &amp; terarah.</h2>
          <ul className="mt-8 space-y-4">
            {points.map(([I, t, b]) => (
              <li key={t} className="flex gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 text-accent"><I size={22} /></span>
                <div><p className="font-bold">{t}</p><p className="text-sm opacity-80">{b}</p></div>
              </li>
            ))}
          </ul>
        </div>
        <div className="relative mb-8 flex items-end gap-2" aria-hidden>
          <LearnerFemale className="h-32 w-32" />
          <LearnerMale className="h-32 w-32" />
        </div>
        <figure className="relative">
          <p className="quran !text-left text-2xl text-accent" lang="ar">وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا</p>
          <figcaption className="mt-1 text-sm opacity-75">“Dan bacalah Al-Qur&apos;an itu dengan tartil.” — QS Al-Muzzammil: 4</figcaption>
        </figure>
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
