"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole, requireViewer } from "@/lib/auth";
import { friendlyError, type ActionState } from "@/lib/errors";
import { PRIVACY_VERSION } from "@/lib/constants";

export async function setConsent(_: ActionState, fd: FormData): Promise<ActionState> {
  const sb = await createClient();
  const { error } = await sb.rpc("rpc_record_consent", { p_kind: String(fd.get("kind")), p_version: PRIVACY_VERSION, p_granted: fd.get("granted") === "1" });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/privasi");
  return { ok: true, message: "Preferensi persetujuan tersimpan." };
}

export async function updateNotifPrefs(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireViewer();
  const sb = await createClient();
  const { error } = await sb.from("notification_preferences").update({ email_enabled: fd.get("email") === "on", whatsapp_enabled: fd.get("whatsapp") === "on" }).eq("user_id", v.userId);
  if (error) return { error: friendlyError(error) };
  return { ok: true, message: "Preferensi notifikasi tersimpan." };
}

export async function updateProfile(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireViewer();
  const sb = await createClient();
  const { error } = await sb.from("profiles").update({ full_name: String(fd.get("full_name")).trim(), timezone: String(fd.get("timezone")) }).eq("id", v.userId);
  if (error) return { error: friendlyError(error) };
  revalidatePath("/privasi");
  return { ok: true, message: "Profil diperbarui." };
}

/** §12.2: permintaan subjek data (akses, koreksi, penghapusan, pencabutan persetujuan). */
export async function createDataRequest(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireViewer();
  const sb = await createClient();
  const { error } = await sb.from("data_requests").insert({
    user_id: String(fd.get("user_id") || v.userId), requested_by: v.userId, kind: String(fd.get("kind")), details: String(fd.get("details") ?? "") || null,
  });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/privasi");
  return { ok: true, message: "Permintaan diterima dan akan diproses oleh Privacy Admin." };
}

export async function handleDataRequest(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireRole("privacy_admin");
  const sb = await createClient();
  const status = String(fd.get("status"));
  const id = String(fd.get("id"));
  const { error } = await sb.from("data_requests").update({
    status, handled_by: v.userId, resolution: String(fd.get("resolution") ?? "") || null,
    closed_at: ["selesai", "ditolak"].includes(status) ? new Date().toISOString() : null,
  }).eq("id", id);
  if (error) return { error: friendlyError(error) };
  await sb.rpc("log_audit", { p_action: "DATA_REQUEST_" + status.toUpperCase(), p_entity: "data_requests", p_entity_id: id, p_subject: null, p_metadata: {} });
  revalidatePath("/privasi/admin");
  return { ok: true, message: "Diperbarui." };
}

export async function handleSafeguarding(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("privacy_admin", "super_admin");
  const sb = await createClient();
  const id = String(fd.get("id"));
  const { error } = await sb.from("safeguarding_reports").update({
    status: String(fd.get("status")), assigned_to: (fd.get("assigned_to") as string) || null,
    resolution: String(fd.get("resolution") ?? "") || null, updated_at: new Date().toISOString(),
  }).eq("id", id);
  if (error) return { error: friendlyError(error) };
  await sb.rpc("log_audit", { p_action: "SAFEGUARDING_UPDATED", p_entity: "safeguarding_reports", p_entity_id: id, p_subject: null, p_metadata: { status: fd.get("status") } });
  revalidatePath("/privasi/admin");
  return { ok: true, message: "Laporan diperbarui." };
}
