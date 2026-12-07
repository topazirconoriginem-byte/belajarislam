"use client";
import Link from "next/link";
import { useEffect } from "react";
import { buttonClass, ErrorState } from "@/components/ui";

/** Batas galat area login: pesan manusiawi, tanpa detail teknis (§28). */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <ErrorState action={<div className="flex flex-wrap justify-center gap-3">
      <button type="button" onClick={reset} className={buttonClass("cta")}>Coba Lagi</button>
      <Link href="/" className={buttonClass("secondary")}>Ke Beranda</Link>
    </div>}>
      Halaman ini belum dapat dimuat. Coba lagi beberapa saat{error.digest ? <> — kode bantuan <span className="font-mono text-xs">{error.digest}</span></> : null}.
    </ErrorState>
  );
}
