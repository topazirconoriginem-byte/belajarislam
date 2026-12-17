import Link from "next/link";
import type { Metadata } from "next";
import { SignUpForm } from "./signup-form";
import { FAMILY_ENABLED } from "@/lib/features";
import { GoogleButton } from "@/components/google-button";

export const metadata: Metadata = { title: "Daftar" };

export default async function DaftarPage({ searchParams }: PageProps<"/daftar">) {
  const sp = await searchParams;
  const asGuardian = FAMILY_ENABLED && sp.sebagai === "wali";
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{asGuardian ? "Daftar sebagai Wali" : "Daftar"}</h1>
      {!FAMILY_ENABLED && <p className="text-sm text-muted">Buat akun, lalu pilih jadwal trial bersama pengajar.</p>}
      {FAMILY_ENABLED && <div className="grid grid-cols-2 gap-1 rounded-2xl border border-line bg-surface p-1 text-sm font-semibold" role="tablist" aria-label="Daftar sebagai">
        <Link href="/daftar" role="tab" aria-selected={!asGuardian} className={`grid min-h-11 place-items-center rounded-xl px-2 text-center ${!asGuardian ? "bg-brand text-brand-ink" : "text-muted hover:bg-brand-soft"}`}>Saya peserta</Link>
        <Link href="/daftar?sebagai=wali" role="tab" aria-selected={asGuardian} className={`grid min-h-11 place-items-center rounded-xl px-2 text-center ${asGuardian ? "bg-brand text-brand-ink" : "text-muted hover:bg-brand-soft"}`}>Orang tua / wali</Link>
      </div>}
      <GoogleButton label="Daftar dengan Google" next={asGuardian ? "/onboarding?sebagai=wali" : "/onboarding"} />
      <div className="text-center text-xs text-muted">atau daftar dengan email</div>
      <SignUpForm flow={asGuardian ? "guardian" : "adult"} />
      <p className="text-sm">Sudah punya akun? <Link href="/masuk" className="text-brand underline">Masuk</Link></p>
    </div>
  );
}
