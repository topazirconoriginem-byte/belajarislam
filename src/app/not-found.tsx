import Link from "next/link";
import { Logo } from "@/components/icons";
import { buttonClass, Empty } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-8 px-4 py-12">
      <Link href="/" aria-label="ilmuone, beranda"><Logo size={36} /></Link>
      <Empty title="Halaman ini tidak kami temukan."
        action={<div className="flex flex-wrap justify-center gap-3">
          <Link href="/" className={buttonClass("cta")}>Ke Beranda</Link>
          <Link href="/program" className={buttonClass("secondary")}>Jelajahi Kelas</Link>
        </div>}>
        Mungkin tautannya sudah berubah. Mari kita mulai lagi dari beranda.
      </Empty>
    </main>
  );
}
