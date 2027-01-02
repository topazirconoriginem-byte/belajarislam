import Link from "next/link";
import { Suspense } from "react";
import { adminContact } from "@/lib/contact";
import { env } from "@/lib/env";
import { FAMILY_ENABLED } from "@/lib/features";
import { getViewer, homeFor } from "@/lib/auth";
import { buttonClass, Skeleton } from "@/components/ui";

const NAV = [["/program", "Kelas"], ["/#materi", "Isi Pelajaran"], ["/#cara-mulai", "Cara Mulai"], ["/#pengajar", "Pengajar"], ["/#faq", "FAQ"]] as const;
import { IconWhatsApp, Logo } from "@/components/icons";
import { ThemeToggle } from "@/components/theme-toggle";
import { IfTrial } from "@/components/trial-cta";

async function AuthButtons() {
  const v = await getViewer();
  return v ? (
    <Link href={homeFor(v)} className={buttonClass("primary")}>Lanjutkan Belajar</Link>
  ) : (
    <>
      <Link href="/masuk" className={buttonClass("secondary", "max-sm:!hidden")}>Masuk</Link>
      <Link href="/daftar" className={buttonClass("primary", "whitespace-nowrap max-sm:px-4")}>Daftar</Link>
    </>
  );
}

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  const contact = adminContact("Pertanyaan tentang ilmuone", "Assalamu'alaikum, saya ingin bertanya tentang belajar di ilmuone.");
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-surface">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-3 min-[360px]:gap-4 min-[360px]:px-4 sm:px-6 lg:px-8">
          <Link href="/" aria-label="ilmuone, beranda" className="py-1 max-[359px]:[zoom:0.85]"><Logo size={34} /></Link>
          <nav className="ml-6 hidden gap-1 whitespace-nowrap text-[0.9375rem] font-medium text-ink-2 lg:flex" aria-label="Navigasi utama">
            {NAV.map(([href, label]) => <Link key={href} href={href} className="rounded-lg px-3 py-2 transition-colors hover:bg-brand-soft/60 hover:text-ink">{label}</Link>)}
          </nav>
          <div className="ml-auto flex items-center gap-0.5 min-[360px]:gap-1.5 sm:gap-2">
            <ThemeToggle />
            {/* Menu mobile/tablet: navigasi utama tersembunyi di < lg */}
            <details className="group relative lg:hidden">
              <summary className="grid h-11 w-11 cursor-pointer list-none place-items-center rounded-lg hover:bg-brand-soft [&::-webkit-details-marker]:hidden" aria-label="Buka menu">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M4 7h16M4 12h16M4 17h16" className="group-open:hidden" /><path d="M6 6l12 12M18 6 6 18" className="hidden group-open:block" /></svg>
              </summary>
              <nav className="absolute right-0 top-12 z-40 grid w-60 gap-1 rounded-2xl border border-line bg-surface p-2 text-base font-semibold shadow-md" aria-label="Menu">
                {NAV.map(([href, label]) => <Link key={href} href={href} className="rounded-lg px-3 py-2.5 hover:bg-brand-soft">{label}</Link>)}
                <Link href="/masuk" className="mt-1 rounded-lg border-t border-line px-3 py-2.5 hover:bg-brand-soft">Masuk</Link>
              </nav>
            </details>
            <Suspense fallback={<Link href="/masuk" className={buttonClass("secondary")}>Masuk</Link>}><AuthButtons /></Suspense>
          </div>
        </div>
      </header>
      <main className="flex-1"><Suspense fallback={<div className="mx-auto max-w-7xl space-y-4 px-4 py-10 sm:px-6 lg:px-8" aria-hidden><Skeleton className="h-10 w-2/3" /><Skeleton className="h-5 w-1/2" /><Skeleton className="mt-6 h-64" /></div>}>{children}</Suspense></main>
      <footer className="relative overflow-hidden bg-deep text-deep-ink">
        <div className="khatam pointer-events-none absolute inset-0 opacity-50 [mask-image:linear-gradient(to_bottom,transparent,black)]" aria-hidden />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-14 text-sm sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.6fr_1fr_1fr] lg:gap-16 lg:px-8">
          <div className="space-y-5 sm:max-lg:col-span-2">
            <Logo size={36} tone="light" />
            <p className="max-w-sm font-display text-xl font-bold leading-snug">Belajar Al-Qur&apos;an dan Islam, lebih mudah dan terarah.</p>
            {/* FR-PUB-06: konsultasi ke admin, bukan ke pengajar */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <a href={contact.href} target="_blank" rel="noopener" className={buttonClass("cta")}>{contact.whatsapp && <IconWhatsApp />} Tanya admin via {contact.whatsapp ? "WhatsApp" : "email"}</a>
              <Link href="/kebijakan/kontak" className="inline-flex min-h-11 items-center font-semibold hover:underline">Kontak lain</Link>
            </div>
            <p><a href={`mailto:${env.supportEmail()}`} className="inline-flex min-h-11 items-center opacity-85 hover:underline">{env.supportEmail()}</a></p>
          </div>
          <div>
            <p className="mb-3 font-display font-bold">Belajar</p>
            <ul className="opacity-85 [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center sm:[&_a]:min-h-8">
              <li><Link href="/program" className="hover:underline">Daftar Kelas</Link></li>
              <li><Link href="/program?program=tahsin" className="hover:underline">Tahsin Al-Qur&apos;an</Link></li>
              <li><Link href="/program?program=pai" className="hover:underline">Agama Islam</Link></li>
              <IfTrial><li><Link href="/belajar/trial" className="hover:underline">Trial kelas</Link></li></IfTrial>
              {FAMILY_ENABLED && <li><Link href="/daftar?sebagai=wali" className="hover:underline">Daftar sebagai orang tua</Link></li>}
              <li><Link href="/istilah" className="hover:underline">Kamus istilah</Link></li>
            </ul>
          </div>
          <div>
            <p className="mb-3 font-display font-bold">Kebijakan</p>
            <ul className="opacity-85 [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center sm:[&_a]:min-h-8">
              <li><Link href="/kebijakan/privasi" className="hover:underline">Pemberitahuan Privasi</Link></li>
              <li><Link href="/kebijakan/syarat" className="hover:underline">Syarat & Ketentuan</Link></li>
              <li><Link href="/kebijakan/refund" className="hover:underline">Pembatalan & Refund</Link></li>
              <li><Link href="/kebijakan/safeguarding" className="hover:underline">{FAMILY_ENABLED ? "Kode Etik & Perlindungan Anak" : "Kode Etik"}</Link></li>
            </ul>
          </div>
        </div>
        <div className="relative border-t border-white/10">
          <p className="mx-auto max-w-7xl px-4 py-5 text-xs opacity-70 sm:px-6 lg:px-8">© ilmuone · Platform belajar Al-Qur&apos;an &amp; Islam</p>
        </div>
      </footer>
    </div>
  );
}
