"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/forms";
import { Field, inputClass, Notice } from "@/components/ui";
import { FAMILY_ENABLED, MIN_SIGNUP_AGE } from "@/lib/features";
import { ageFromYm } from "@/lib/format";
import { signUp } from "../actions";

const thisYear = new Date().getFullYear();
const years = Array.from({ length: 90 }, (_, i) => thisYear - MIN_SIGNUP_AGE - i + 2); // sedikit lebih muda agar age gate memberi pesan ramah
const months = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

export function SignUpForm({ flow }: { flow: "adult" | "guardian" }) {
  const [state, action] = useActionState(signUp, undefined);
  const [y, setY] = useState("");
  const [m, setM] = useState("");
  const ym = y && m ? `${y}-${m}` : "";
  const age = ym ? ageFromYm(ym) : null;

  if (state?.ok) return <Notice tone="ok">{state.message}</Notice>;

  return (
    <form action={action} className="space-y-4">
      {state?.error && <Notice tone="danger">{state.error}</Notice>}
      <input type="hidden" name="flow" value={flow} />
      <input type="hidden" name="birth_ym" value={ym} />
      <Field label="Nama lengkap"><input name="full_name" required className={inputClass} autoComplete="name" /></Field>
      <Field label="Email"><input name="email" type="email" required className={inputClass} autoComplete="email" /></Field>
      <Field label="Kata sandi" hint="Minimal 10 karakter">
        <input name="password" type="password" minLength={10} required className={inputClass} autoComplete="new-password" />
      </Field>
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium">Tahun & bulan lahir</legend>
        <div className="grid grid-cols-2 gap-2">
          <select aria-label="Bulan lahir" value={m} onChange={(e) => setM(e.target.value)} required className={inputClass}>
            <option value="">Bulan</option>
            {months.map((name, i) => <option key={name} value={String(i + 1).padStart(2, "0")}>{name}</option>)}
          </select>
          <select aria-label="Tahun lahir" value={y} onChange={(e) => setY(e.target.value)} required className={inputClass}>
            <option value="">Tahun</option>
            {years.map((yr) => <option key={yr} value={yr}>{yr}</option>)}
          </select>
        </div>
        <p className="text-xs text-muted">Kami hanya menyimpan tahun & bulan, untuk memastikan layanan sesuai usia.</p>
      </fieldset>
      {!FAMILY_ENABLED && age != null && age < MIN_SIGNUP_AGE && <Notice tone="warn">Mohon maaf, ilmuone saat ini untuk usia {MIN_SIGNUP_AGE} tahun ke atas.</Notice>}
      {FAMILY_ENABLED && age != null && age < 13 && (
        <Notice tone="warn">Anak di bawah 13 tahun didaftarkan oleh orang tua. <a href="/daftar?sebagai=wali" className="font-semibold underline">Daftar sebagai orang tua</a>, lalu tambahkan profil anak dan pilih kelas anak (usia 3–6 tahun).</Notice>
      )}
      {FAMILY_ENABLED && flow === "adult" && age != null && age >= 13 && age < 18 && (
        <Notice tone="warn">Karena usiamu di bawah 18 tahun, akun akan aktif setelah orang tua/wali menyetujui. Kamu akan diminta email wali setelah verifikasi.</Notice>
      )}
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium">{flow === "guardian" ? "Jenis kelamin Anda" : "Jenis kelamin"}</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["ikhwan", "akhwat"] as const).map((g) => (
            <label key={g} className="flex min-h-11 items-center gap-2 rounded-xl border border-line px-3">
              <input type="radio" name="learning_group" value={g} required /> {g === "ikhwan" ? "Laki-laki" : "Perempuan"}
            </label>
          ))}
        </div>
        <p className="text-xs text-muted">Agar pengajar trial dan privatmu sesama jenis, dan untuk kelas yang khusus laki-laki atau perempuan. Tidak dipakai untuk hal lain.</p>
      </fieldset>
      <label className="flex gap-2 text-sm">
        <input type="checkbox" name="privacy" required className="mt-1" />
        <span>Saya telah membaca <Link href="/kebijakan/privasi" className="underline" target="_blank">Pemberitahuan Privasi</Link> dan menyetujui <Link href="/kebijakan/syarat" className="underline" target="_blank">Syarat & Ketentuan</Link>.</span>
      </label>
      <SubmitButton variant="cta" className="w-full">{flow === "guardian" ? "Daftar sebagai Wali" : "Daftar"}</SubmitButton>
    </form>
  );
}
