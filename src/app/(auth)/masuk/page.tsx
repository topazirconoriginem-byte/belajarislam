import Link from "next/link";
import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, inputClass, Notice, buttonClass } from "@/components/ui";
import { signIn, signInWithGoogle } from "../actions";

export const metadata: Metadata = { title: "Masuk" };

export default async function MasukPage({ searchParams }: PageProps<"/masuk">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "";
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Masuk</h1>
      {sp.err && <Notice tone="danger">Tautan tidak valid atau kedaluwarsa. Silakan coba lagi.</Notice>}
      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={next || "/onboarding"} />
        <button className={buttonClass("secondary", "w-full")}>Masuk dengan Google</button>
      </form>
      <div className="text-center text-xs text-muted">atau</div>
      <ActionForm action={signIn}>
        <input type="hidden" name="next" value={next} />
        <Field label="Email"><input name="email" type="email" required autoComplete="email" className={inputClass} /></Field>
        <Field label="Kata sandi"><input name="password" type="password" required autoComplete="current-password" className={inputClass} /></Field>
        <SubmitButton className="w-full">Masuk</SubmitButton>
      </ActionForm>
      <div className="flex justify-between text-sm">
        <Link href="/lupa-sandi" className="text-brand underline">Lupa kata sandi?</Link>
        <Link href="/daftar" className="text-brand underline">Belum punya akun? Daftar</Link>
      </div>
    </div>
  );
}
