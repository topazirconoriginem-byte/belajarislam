import Link from "next/link";
import { Suspense } from "react";
import { env } from "@/lib/env";
import { getViewer, homeFor } from "@/lib/auth";
import { buttonClass } from "@/components/ui";
import { IconWhatsApp, Logo } from "@/components/icons";
import { ThemeToggle } from "@/components/theme-toggle";

async function AuthButtons() {
  const v = await getViewer();
  return v ? (
    <Link href={homeFor(v)} className={buttonClass("cta")}>Ruang Belajar</Link>
  ) : (
    <>
      <Link href="/masuk" className={buttonClass("ghost", "max-sm:!hidden")}>Masuk</Link>
      <Link href="/daftar" className={buttonClass("cta", "whitespace-nowrap max-sm:px-4")}>Daftar gratis</Link>
    </>
  );
}

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  const wa = `https://wa.me/${env.adminWhatsapp()}?text=${encodeURIComponent("Assalamu'alaikum, saya ingin konsultasi belajar Al-Qur'an dan agama Islam di Nahwa.")}`;
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-2.5">
          <Link href="/" aria-label="Nahwa, beranda"><Logo size={34} tagline /></Link>
          <nav className="ml-4 hidden gap-5 whitespace-nowrap text-sm font-medium lg:flex">
            <Link href="/program" className="hover:text-brand">Program & Kelas</Link>
            <Link href="/#materi" className="hover:text-brand">Materi</Link>
            <Link href="/#cara-kerja" className="hover:text-brand">Cara Kerja</Link>
            <Link href="/#pengajar" className="hover:text-brand">Pengajar</Link>
            <Link href="/#faq" className="hover:text-brand">FAQ</Link>
          </nav>
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            {/* Menu mobile/tablet: navigasi utama tersembunyi di < lg */}
            <details className="group relative lg:hidden">
              <summary className="grid h-11 w-11 cursor-pointer list-none place-items-center rounded-full hover:bg-brand-soft [&::-webkit-details-marker]:hidden" aria-label="Buka menu">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M4 7h16M4 12h16M4 17h16" className="group-open:hidden" /><path d="M6 6l12 12M18 6 6 18" className="hidden group-open:block" /></svg>
              </summary>
              <nav className="absolute right-0 top-12 z-40 grid w-56 gap-1 rounded-2xl border border-line bg-surface p-2 text-base font-semibold shadow-xl">
                <Link href="/program" className="rounded-xl px-3 py-2.5 hover:bg-brand-soft">Program & Kelas</Link>
                <Link href="/#materi" className="rounded-xl px-3 py-2.5 hover:bg-brand-soft">Materi</Link>
                <Link href="/#cara-kerja" className="rounded-xl px-3 py-2.5 hover:bg-brand-soft">Cara Kerja</Link>
                <Link href="/#pengajar" className="rounded-xl px-3 py-2.5 hover:bg-brand-soft">Pengajar</Link>
                <Link href="/#faq" className="rounded-xl px-3 py-2.5 hover:bg-brand-soft">FAQ</Link>
                <Link href="/masuk" className="rounded-xl border-t border-line px-3 py-2.5 hover:bg-brand-soft">Masuk</Link>
              </nav>
            </details>
            <Suspense fallback={<Link href="/masuk" className={buttonClass("ghost")}>Masuk</Link>}><AuthButtons /></Suspense>
          </div>
        </div>
      </header>
      <main className="flex-1"><Suspense fallback={<div className="mx-auto h-96 max-w-6xl animate-pulse px-4 py-10" />}>{children}</Suspense></main>
      <footer className="bg-deep text-deep-ink">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <Logo size={34} tagline tone="light" />
            <p className="opacity-80">Belajar ngaji dan dasar agama Islam online, dari nol, tanpa malu. Tahsin, tajwid, akidah, fiqh, hafalan, dan doa harian bersama pengajar.</p>
          </div>
          <div>
            <p className="mb-2 font-bold">Belajar</p>
            <ul className="space-y-1.5 opacity-85">
              <li><Link href="/program" className="hover:underline">Program & kelas</Link></li>
              <li><Link href="/program?program=tahsin" className="hover:underline">Tahsin Al-Qur&apos;an</Link></li>
              <li><Link href="/program?program=pai" className="hover:underline">Agama Islam</Link></li>
              <li><Link href="/program?format=privat" className="hover:underline">Paket privat</Link></li>
              <li><Link href="/daftar?sebagai=wali" className="hover:underline">Daftar sebagai orang tua</Link></li>
              <li><Link href="/istilah" className="hover:underline">Kamus istilah</Link></li>
            </ul>
          </div>
          <div>
            <p className="mb-2 font-bold">Kebijakan</p>
            <ul className="space-y-1.5 opacity-85">
              <li><Link href="/kebijakan/privasi" className="hover:underline">Pemberitahuan Privasi</Link></li>
              <li><Link href="/kebijakan/syarat" className="hover:underline">Syarat & Ketentuan</Link></li>
              <li><Link href="/kebijakan/refund" className="hover:underline">Pembatalan & Refund</Link></li>
              <li><Link href="/kebijakan/safeguarding" className="hover:underline">Kode Etik & Perlindungan Anak</Link></li>
            </ul>
          </div>
          <div className="space-y-3">
            <p className="font-bold">Butuh bantuan memilih kelas?</p>
            {/* FR-PUB-06: konsultasi ke admin, bukan ke pengajar */}
            <a href={wa} target="_blank" rel="noopener" className={buttonClass("cta", "w-full")}><IconWhatsApp /> Konsultasi via WhatsApp</a>
            <Link href="/kebijakan/kontak" className="block opacity-85 hover:underline">Kontak lain</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
