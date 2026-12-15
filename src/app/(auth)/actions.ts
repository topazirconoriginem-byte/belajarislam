"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { friendlyError, type ActionState } from "@/lib/errors";
import { ageFromYm } from "@/lib/format";
import { getViewer, homeFor } from "@/lib/auth";
import { FAMILY_ENABLED, MIN_SIGNUP_AGE } from "@/lib/features";
import { PRIVACY_VERSION as CURRENT_PRIVACY_VERSION } from "@/lib/constants";


const signUpSchema = z.object({
  full_name: z.string().trim().min(2, "Nama minimal 2 huruf").max(120),
  email: z.email("Email tidak valid"),
  password: z.string().min(10, "Kata sandi minimal 10 karakter"),
  birth_ym: z.string().regex(/^\d{4}-\d{2}$/, "Isi tahun & bulan lahir"),
  learning_group: z.enum(["ikhwan", "akhwat"], { message: "Pilih kelompok belajar" }),
  flow: z.enum(["adult", "guardian"]),
  privacy: z.literal("on", { message: "Setujui Pemberitahuan Privasi & Syarat Ketentuan" }),
});

export async function signUp(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = signUpSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const age = ageFromYm(d.birth_ym);
  if (!FAMILY_ENABLED) d.flow = "adult";
  // FR-ACC-02: di bawah usia minimum ditolak dengan pesan ramah (juga ditegakkan di database)
  if (age == null || age < MIN_SIGNUP_AGE) return { error: `Mohon maaf, ilmuone saat ini untuk usia ${MIN_SIGNUP_AGE} tahun ke atas.` };
  if (d.flow === "guardian" && age < 18) return { error: "Akun wali harus berusia 18 tahun ke atas." };
  const flow = d.flow === "guardian" ? "guardian" : age < 18 ? "teen" : "adult";

  const sb = await createClient();
  const { error } = await sb.auth.signUp({
    email: d.email,
    password: d.password,
    options: {
      emailRedirectTo: `${env.siteUrl()}/auth/callback?next=/onboarding`,
      data: { full_name: d.full_name, birth_ym: d.birth_ym, learning_group: d.learning_group, flow, privacy_version: CURRENT_PRIVACY_VERSION },
    },
  });
  if (error) return { error: friendlyError(error) };
  return {
    ok: true,
    message:
      flow === "teen"
        ? "Cek email untuk verifikasi. Setelah masuk, kirim permintaan persetujuan ke orang tua/wali — akunmu aktif setelah wali menyetujui."
        : "Cek email untuk verifikasi akun, lalu masuk.",
  };
}

export async function signIn(_: ActionState, fd: FormData): Promise<ActionState> {
  const email = String(fd.get("email") ?? "");
  const password = String(fd.get("password") ?? "");
  const sb = await createClient();
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) return { error: "Email atau kata sandi salah, atau email belum diverifikasi." };
  const next = String(fd.get("next") ?? "");
  const v = await getViewer();
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : v ? homeFor(v) : "/belajar");
}

export async function signInWithGoogle(fd: FormData) {
  const sb = await createClient();
  const raw = String(fd.get("next") ?? "");
  // Hanya path internal (cegah open redirect); default onboarding — yang langsung meneruskan pengguna lama ke berandanya
  const next = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/onboarding";
  // signInWithOAuth hanya menyusun URL; bila provider nonaktif, Supabase membalas JSON mentah 400.
  // Cek dulu agar pengguna mendapat pesan ramah.
  if (!(await googleEnabled())) redirect("/masuk?err=google");
  const { data, error } = await sb.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${env.siteUrl()}/auth/callback?next=${encodeURIComponent(next)}`,
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) {
    console.error("[auth] Google OAuth gagal:", error?.message);
    redirect("/masuk?err=google");
  }
  redirect(data.url);
}

async function googleEnabled(): Promise<boolean> {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return true;
    const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key }, signal: AbortSignal.timeout(3000) });
    if (!res.ok) return true; // jangan blokir bila pengecekan sendiri gagal
    const s = (await res.json()) as { external?: Record<string, boolean> };
    return s.external?.google !== false;
  } catch {
    return true;
  }
}

export async function signOut() {
  const sb = await createClient();
  await sb.auth.signOut({ scope: "local" });
  redirect("/");
}

/** FR-ACC-08: logout semua perangkat. */
export async function signOutEverywhere() {
  const sb = await createClient();
  await sb.auth.signOut({ scope: "global" });
  redirect("/masuk");
}

export async function requestPasswordReset(_: ActionState, fd: FormData): Promise<ActionState> {
  const sb = await createClient();
  await sb.auth.resetPasswordForEmail(String(fd.get("email") ?? ""), { redirectTo: `${env.siteUrl()}/auth/callback?next=/atur-sandi` });
  return { ok: true, message: "Jika email terdaftar, tautan atur ulang kata sandi telah dikirim." };
}

export async function updatePassword(_: ActionState, fd: FormData): Promise<ActionState> {
  const pw = String(fd.get("password") ?? "");
  if (pw.length < 10) return { error: "Kata sandi minimal 10 karakter" };
  const sb = await createClient();
  const { error } = await sb.auth.updateUser({ password: pw });
  if (error) return { error: friendlyError(error) };
  return { ok: true, message: "Kata sandi diperbarui." };
}

const onboardingSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  birth_ym: z.string().regex(/^\d{4}-\d{2}$/, "Isi tahun & bulan lahir"),
  learning_group: z.enum(["ikhwan", "akhwat"], { message: "Pilih kelompok belajar" }),
  timezone: z.string().default("Asia/Jakarta"),
  as_guardian: z.string().optional(),
  privacy: z.literal("on", { message: "Setujui Pemberitahuan Privasi & Syarat Ketentuan" }),
});

export async function completeOnboarding(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = onboardingSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const age = ageFromYm(d.birth_ym);
  if (age == null || age < MIN_SIGNUP_AGE) return { error: `Mohon maaf, ilmuone saat ini untuk usia ${MIN_SIGNUP_AGE} tahun ke atas.` };
  const asGuardian = FAMILY_ENABLED && d.as_guardian === "on";
  const sb = await createClient();
  const { error } = await sb.rpc("rpc_complete_onboarding", {
    p_full_name: d.full_name, p_birth_ym: d.birth_ym, p_learning_group: d.learning_group,
    p_timezone: d.timezone, p_as_guardian: asGuardian,
  });
  if (error) return { error: friendlyError(error) };
  await recordBaseConsents(sb);
  redirect(age < 18 ? "/belajar/persetujuan-wali" : asGuardian ? "/wali" : "/belajar");
}

async function recordBaseConsents(sb: Awaited<ReturnType<typeof createClient>>) {
  // Acknowledgement Privacy Notice & S&K berversi (§12.2)
  await sb.rpc("rpc_record_consent", { p_kind: "privacy_notice", p_version: CURRENT_PRIVACY_VERSION, p_granted: true });
  await sb.rpc("rpc_record_consent", { p_kind: "terms", p_version: CURRENT_PRIVACY_VERSION, p_granted: true });
}

/** Dipanggil setelah verifikasi email untuk mencatat acknowledgement saat pendaftaran. */
export async function acknowledgePrivacyAfterSignup() {
  const sb = await createClient();
  await recordBaseConsents(sb);
  const v = await getViewer();
  redirect(!v ? "/masuk" : v.profile.status === "pending_guardian" ? "/belajar/persetujuan-wali" : homeFor(v));
}
