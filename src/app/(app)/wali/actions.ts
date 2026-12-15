"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { requireViewer } from "@/lib/auth";
import { friendlyError, type ActionState } from "@/lib/errors";
import { sendWhatsApp } from "@/lib/integrations/notify";
import { env } from "@/lib/env";
import { GUARDIAN_CONSENT_VERSION } from "@/lib/constants";


/** §11.4: verifikasi nomor WhatsApp wali via OTP. Kode dibuat di server (service role), hanya hash disimpan. */
export async function startPhoneOtp(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireViewer();
  const phone = String(fd.get("phone") ?? "").replace(/[\s-]/g, "");
  const { data: code, error } = await createAdminClient().rpc("svc_start_phone_verification", { p_user: v.userId, p_phone: phone });
  if (error) return { error: friendlyError(error) };
  await sendWhatsApp(phone, "kode_verifikasi", [String(code)]);
  if (!env.whatsappApiUrl() && process.env.NODE_ENV !== "production") console.info(`[otp:dev] ${phone} → ${code}`);
  return { ok: true, message: "Kode dikirim via WhatsApp. Berlaku 10 menit." };
}

export async function verifyPhoneOtp(_: ActionState, fd: FormData): Promise<ActionState> {
  const sb = await createClient();
  const { data, error } = await sb.rpc("rpc_verify_phone", { p_code: String(fd.get("code") ?? "").trim() });
  if (error) return { error: friendlyError(error) };
  if (!data) return { error: "Kode salah." };
  revalidatePath("/wali");
  return { ok: true, message: "Nomor WhatsApp terverifikasi." };
}

/** FR-ACC-03: wali membuat profil remaja → undangan login dikirim ke email remaja. */
export async function createMinor(_: ActionState, fd: FormData): Promise<ActionState> {
  if (fd.get("consent") !== "on") return { error: "Centang pernyataan persetujuan wali." };
  const sb = await createClient();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const { data: inviteId, error } = await sb.rpc("rpc_guardian_create_minor_invite", {
    p_full_name: String(fd.get("full_name") ?? "").trim(),
    p_birth_ym: String(fd.get("birth_ym") ?? ""),
    p_learning_group: String(fd.get("learning_group") ?? ""),
    p_email: email,
    p_consent_version: GUARDIAN_CONSENT_VERSION,
  });
  if (error) return { error: friendlyError(error) };
  const { error: invErr } = await createAdminClient().auth.admin.inviteUserByEmail(email, {
    data: { flow: "minor_invite", minor_invite_id: inviteId },
    redirectTo: `${env.siteUrl()}/auth/callback?next=/atur-sandi`,
  });
  if (invErr) return { error: "Profil dibuat, tetapi undangan email gagal dikirim. Hubungi admin." };
  revalidatePath("/wali");
  return { ok: true, message: `Undangan login dikirim ke ${email}.` };
}

/**
 * Profil anak 3–12 tahun tanpa login: orang tua membuat permintaan (RPC, cek usia & hak),
 * lalu server membuat auth user sintetis tanpa password (service role) yang divalidasi trigger.
 */
export async function addChild(_: ActionState, fd: FormData): Promise<ActionState> {
  if (fd.get("consent") !== "on") return { error: "Centang pernyataan persetujuan orang tua." };
  const sb = await createClient();
  const { data, error } = await sb.rpc("rpc_guardian_add_child", {
    p_name: String(fd.get("full_name") ?? "").trim(),
    p_birth_ym: String(fd.get("birth_ym") ?? ""),
    p_group: String(fd.get("learning_group") ?? ""),
  });
  if (error) return { error: friendlyError(error) };
  const req = (data as { request_id: string; token: string }[] | null)?.[0];
  if (!req) return { error: "Gagal membuat profil anak." };
  const { error: e2 } = await createAdminClient().auth.admin.createUser({
    email: `anak-${req.request_id}@anak.nahwa.invalid`,
    email_confirm: true,
    user_metadata: { flow: "child", child_request_id: req.request_id, token: req.token },
  });
  if (e2) return { error: "Profil anak gagal dibuat. Coba lagi atau hubungi admin." };
  revalidatePath("/wali");
  return { ok: true, message: "Profil anak dibuat. Sekarang Anda bisa mendaftarkannya ke kelas anak." };
}

/** §6.3: wali menyetujui permintaan remaja yang mendaftar sendiri. */
export async function approveConsent(_: ActionState, fd: FormData): Promise<ActionState> {
  if (fd.get("consent") !== "on") return { error: "Centang pernyataan persetujuan." };
  const sb = await createClient();
  const { error } = await sb.rpc("rpc_guardian_approve", { p_token: String(fd.get("token")), p_document_version: GUARDIAN_CONSENT_VERSION });
  if (error) return { error: friendlyError(error) };
  redirect("/wali?ok=approved");
}

export async function revokeConsent(_: ActionState, fd: FormData): Promise<ActionState> {
  const sb = await createClient();
  const { error } = await sb.rpc("rpc_guardian_revoke", { p_minor: String(fd.get("minor_id")), p_reason: String(fd.get("reason") ?? "") || null });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/wali");
  return { ok: true, message: "Persetujuan dicabut. Akun remaja dinonaktifkan sementara." };
}

/** FR-GRD-05 / §11.3: saluran laporan safeguarding (juga dipakai peserta & pengajar). */
export async function reportConcern(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireViewer();
  const sb = await createClient();
  const { error } = await sb.from("safeguarding_reports").insert({
    reporter_id: v.userId,
    subject_user_id: (fd.get("subject_user_id") as string) || null,
    class_id: (fd.get("class_id") as string) || null,
    category: String(fd.get("category")),
    description: String(fd.get("description") ?? "").trim(),
  });
  if (error) return { error: friendlyError(error) };
  // Beri tahu petugas safeguarding (privacy admin) — tanpa isi laporan di notifikasi
  const admin = createAdminClient();
  const { data: officers } = await admin.from("user_roles").select("user_id").in("role", ["privacy_admin", "admin", "super_admin"]);
  if (officers?.length) await admin.from("notifications").insert(officers.map((o) => ({ user_id: o.user_id, channel: "email", template: "safeguarding_new", payload: {} })));
  return { ok: true, message: "Laporan diterima dan akan ditangani petugas dalam 48 jam. Terima kasih." };
}
