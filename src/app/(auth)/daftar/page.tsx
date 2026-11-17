import Link from "next/link";
import type { Metadata } from "next";
import { SignUpForm } from "./signup-form";

export const metadata: Metadata = { title: "Daftar" };

export default async function DaftarPage({ searchParams }: PageProps<"/daftar">) {
  const sp = await searchParams;
  const asGuardian = sp.sebagai === "wali";
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{asGuardian ? "Daftar sebagai Wali" : "Daftar"}</h1>
      <div className="flex gap-2 text-sm">
        <Link href="/daftar" className={!asGuardian ? "font-semibold text-brand underline" : "text-muted"}>Saya peserta</Link>
        <span className="text-muted">·</span>
        <Link href="/daftar?sebagai=wali" className={asGuardian ? "font-semibold text-brand underline" : "text-muted"}>Saya orang tua/wali remaja</Link>
      </div>
      <SignUpForm flow={asGuardian ? "guardian" : "adult"} />
      <p className="text-sm">Sudah punya akun? <Link href="/masuk" className="text-brand underline">Masuk</Link></p>
    </div>
  );
}
