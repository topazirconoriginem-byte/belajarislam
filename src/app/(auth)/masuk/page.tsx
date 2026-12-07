import Link from "next/link";
import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, inputClass, Notice } from "@/components/ui";
import { GoogleButton } from "@/components/google-button";
import { signIn } from "../actions";

export const metadata: Metadata = { title: "Masuk" };

export default async function MasukPage({ searchParams }: PageProps<"/masuk">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "";
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Masuk</h1>
      {sp.err === "google" ? (
        <Notice tone="danger">Masuk dengan Google sedang tidak dapat digunakan. Silakan masuk dengan email & kata sandi, atau coba lagi nanti.</Notice>
      ) : sp.err ? (
        <Notice tone="danger">Tautan tidak valid atau kedaluwarsa. Silakan coba lagi.</Notice>
      ) : null}
      <GoogleButton label="Masuk dengan Google" next={next || "/onboarding"} />
      <div className="text-center text-xs text-muted">atau</div>
      <ActionForm action={signIn}>
        <input type="hidden" name="next" value={next} />
        <Field label="Email"><input name="email" type="email" required autoComplete="email" className={inputClass} /></Field>
        <Field label="Kata sandi"><input name="password" type="password" required autoComplete="current-password" className={inputClass} /></Field>
        <SubmitButton variant="cta" className="w-full">Masuk</SubmitButton>
      </ActionForm>
      <div className="flex justify-between text-sm">
        <Link href="/lupa-sandi" className="text-brand underline">Lupa kata sandi?</Link>
        <Link href="/daftar" className="text-brand underline">Belum punya akun? Daftar</Link>
      </div>
    </div>
  );
}
