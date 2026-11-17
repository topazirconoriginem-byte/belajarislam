import Link from "next/link";
import { Suspense } from "react";
import { env } from "@/lib/env";
import { getViewer, homeFor } from "@/lib/auth";
import { buttonClass } from "@/components/ui";
import { IconWhatsApp, Khatam } from "@/components/icons";
import { ThemeToggle } from "@/components/theme-toggle";

async function AuthButtons() {
  const v = await getViewer();
  return v ? (
    <Link href={homeFor(v)} className={buttonClass("primary")}>Ruang Belajar</Link>
  ) : (
    <>
      <Link href="/masuk" className={buttonClass("ghost")}>Masuk</Link>
      <Link href="/daftar" className={buttonClass("primary")}>Daftar</Link>
    </>
  );
}

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  const wa = `https://wa.me/${env.adminWhatsapp()}?text=${encodeURIComponent("Assalamu'alaikum, saya ingin konsultasi belajar Al-Qur'an di Nahwa Institute.")}`;
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
          <Link href="/" className="flex items-center gap-2 font-display text-xl font-bold text-ink"><Khatam size={28} className="text-accent" />Nahwa</Link>
          <nav className="hidden gap-4 text-sm sm:flex">
            <Link href="/program" className="hover:text-brand">Program & Kelas</Link>
            <Link href="/#cara-kerja" className="hover:text-brand">Cara Kerja</Link>
            <Link href="/#pengajar" className="hover:text-brand">Pengajar</Link>
            <Link href="/#faq" className="hover:text-brand">FAQ</Link>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <Suspense fallback={<Link href="/masuk" className={buttonClass("ghost")}>Masuk</Link>}><AuthButtons /></Suspense>
          </div>
        </div>
      </header>
      <main className="flex-1"><Suspense fallback={<div className="mx-auto h-96 max-w-6xl animate-pulse px-4 py-10" />}>{children}</Suspense></main>
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 text-sm sm:grid-cols-3">
          <div>
            <div className="flex items-center gap-2 font-display text-lg font-bold"><Khatam size={24} className="text-accent" />Nahwa Institute</div>
            <p className="mt-2 text-muted">Belajar ngaji dari nol, tanpa malu. Materi diperiksa dewan ulama.</p>
          </div>
          <ul className="space-y-1.5">
            <li><Link href="/kebijakan/privasi" className="hover:underline">Pemberitahuan Privasi</Link></li>
            <li><Link href="/kebijakan/syarat" className="hover:underline">Syarat & Ketentuan</Link></li>
            <li><Link href="/kebijakan/refund" className="hover:underline">Kebijakan Pembatalan & Refund</Link></li>
            <li><Link href="/kebijakan/safeguarding" className="hover:underline">Kode Etik & Perlindungan Anak</Link></li>
            <li><Link href="/istilah" className="hover:underline">Kamus istilah</Link></li>
          </ul>
          <div className="space-y-2">
            <Link href="/kebijakan/kontak" className="hover:underline">Kontak</Link>
            {/* FR-PUB-06: konsultasi ke admin, bukan ke pengajar */}
            <a href={wa} target="_blank" rel="noopener" className={buttonClass("secondary", "w-full")}><IconWhatsApp /> Konsultasi via WhatsApp</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
