"use server";
import { revalidatePath } from "next/cache";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { friendlyError, type ActionState } from "@/lib/errors";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const opt = (fd: FormData, k: string) => str(fd, k) || null;
const list = (fd: FormData, k: string) => str(fd, k).split(",").map((x) => x.trim()).filter(Boolean).slice(0, 12);
const MAX = 4 * 1024 * 1024;
const PHOTO_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const DOC_TYPES: Record<string, string> = { ...PHOTO_TYPES, "application/pdf": "pdf" };

function fileOf(fd: FormData, k: string): File | null {
  const f = fd.get(k);
  return f instanceof File && f.size > 0 ? f : null;
}
const revalidate = (id: string) => {
  revalidatePath(`/admin/pengajar/${id}`);
  revalidatePath("/admin/pengajar");
  revalidatePath(`/profil-pengajar/${id}`);
  revalidatePath("/");
};
async function audit(action: string, entity: string, id: string, subject: string, meta: Record<string, unknown>) {
  const sb = await createClient();
  await sb.rpc("log_audit", { p_action: action, p_entity: entity, p_entity_id: id, p_subject: subject, p_metadata: meta });
}

/** Profil publik pengajar: identitas, ringkasan, pendidikan, pengalaman, keahlian, foto. */
export async function saveTeacherProfile(_: unknown, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const sb = await createClient();
  const id = str(fd, "user_id");
  const years = Number(fd.get("experience_years") || 0);
  const since = Number(fd.get("teaching_since") || 0);
  const video = opt(fd, "intro_video_url");
  if (video && !/^https:\/\//.test(video)) return { error: "Link video harus diawali https://" };
  const patch: Record<string, unknown> = {
    display_name: str(fd, "display_name"), headline: opt(fd, "headline"), bio: opt(fd, "bio"), method_sanad: opt(fd, "method_sanad"),
    education: opt(fd, "education"), experience_years: years || null, teaching_since: since || null,
    specialties: list(fd, "specialties"), languages: list(fd, "languages"), intro_video_url: video,
    levels_taught: list(fd, "levels_taught").map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 20),
  };
  const photo = fileOf(fd, "photo");
  if (photo) {
    const ext = PHOTO_TYPES[photo.type];
    if (!ext) return { error: "Foto harus JPG, PNG, atau WebP" };
    if (photo.size > 2 * 1024 * 1024) return { error: "Foto maksimal 2 MB" };
    const path = `teachers/${id}-${Date.now()}.${ext}`;
    const { error } = await createAdminClient().storage.from("public-media").upload(path, photo, { contentType: photo.type, upsert: true });
    if (error) return { error: `Gagal mengunggah foto: ${error.message}` };
    patch.photo_path = path;
  }
  if (!patch.display_name) return { error: "Nama tampilan wajib diisi" };
  const { error } = await sb.from("teacher_profiles").update(patch).eq("user_id", id);
  if (error) return { error: friendlyError(error) };
  await audit("TEACHER_PROFILE_UPDATED", "teacher_profiles", id, id, { fields: Object.keys(patch) });
  revalidate(id);
  return { ok: true, message: "Profil pengajar disimpan." };
}

/** Tambah/ubah kredensial + dokumen bukti (privat). Isi yang berubah otomatis kembali "menunggu verifikasi". */
export async function saveCredential(_: unknown, fd: FormData): Promise<ActionState> {
  const v = await requireRole("admin");
  const sb = await createClient();
  const teacher = str(fd, "teacher_id");
  const id = str(fd, "id");
  const row: Record<string, unknown> = {
    kind: str(fd, "kind"), title: str(fd, "title"), issuer: opt(fd, "issuer"), credential_number: opt(fd, "credential_number"),
    issued_on: opt(fd, "issued_on"), valid_until: opt(fd, "valid_until"), description: opt(fd, "description"),
    is_public: fd.get("is_public") === "on", sort_order: Number(fd.get("sort_order") || 0),
  };
  if (!row.title) return { error: "Judul kredensial wajib diisi" };
  const doc = fileOf(fd, "document");
  if (doc) {
    if (!DOC_TYPES[doc.type]) return { error: "Dokumen harus PDF, JPG, PNG, atau WebP" };
    if (doc.size > MAX) return { error: "Dokumen maksimal 4 MB" };
  }
  const res = id
    ? await sb.from("teacher_certifications").update(row).eq("id", id).select("id").single()
    : await sb.from("teacher_certifications").insert({ ...row, teacher_id: teacher, created_by: v.userId }).select("id").single();
  if (res.error) return { error: friendlyError(res.error) };
  const cid = res.data.id;
  if (doc) {
    const path = `${teacher}/${cid}.${DOC_TYPES[doc.type]}`;
    const { error } = await createAdminClient().storage.from("credentials").upload(path, doc, { contentType: doc.type, upsert: true });
    if (error) return { error: `Kredensial tersimpan, tetapi dokumen gagal diunggah: ${error.message}` };
    const { error: uErr } = await sb.from("teacher_certifications").update({ document_path: path, document_mime: doc.type }).eq("id", cid);
    if (uErr) return { error: friendlyError(uErr) };
  }
  await audit(id ? "CREDENTIAL_UPDATED" : "CREDENTIAL_ADDED", "teacher_certifications", cid, teacher, { title: row.title, kind: row.kind, document: !!doc });
  revalidate(teacher);
  return { ok: true, message: id ? "Kredensial diperbarui — menunggu verifikasi ulang bila isinya berubah." : "Kredensial ditambahkan — menunggu verifikasi." };
}

export async function reviewCredential(_: unknown, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const sb = await createClient();
  const { error } = await sb.rpc("rpc_review_credential", { p_id: str(fd, "id"), p_approve: fd.get("approve") === "1", p_note: opt(fd, "note") });
  if (error) return { error: friendlyError(error) };
  revalidate(str(fd, "teacher_id"));
  return { ok: true, message: fd.get("approve") === "1" ? "Kredensial terverifikasi dan tampil di profil publik." : "Kredensial ditolak." };
}

export async function deleteCredential(_: unknown, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const sb = await createClient();
  const id = str(fd, "id");
  const teacher = str(fd, "teacher_id");
  const { data: c } = await sb.from("teacher_certifications").select("title, document_path").eq("id", id).single();
  const { error } = await sb.from("teacher_certifications").delete().eq("id", id);
  if (error) return { error: friendlyError(error) };
  if (c?.document_path) await createAdminClient().storage.from("credentials").remove([c.document_path]);
  await audit("CREDENTIAL_DELETED", "teacher_certifications", id, teacher, { title: c?.title });
  revalidate(teacher);
  return { ok: true, message: "Kredensial dihapus." };
}

/** Verifikasi profil (syarat tampil publik) — dipisah agar jelas siapa yang memverifikasi. */
export async function setProfileVerified(_: unknown, fd: FormData): Promise<ActionState> {
  const v = await requireRole("admin");
  const sb = await createClient();
  const id = str(fd, "user_id");
  const on = fd.get("verified") === "1";
  const { error } = await sb.from("teacher_profiles").update({ profile_verified_at: on ? new Date().toISOString() : null, profile_verified_by: on ? v.userId : null }).eq("user_id", id);
  if (error) return { error: friendlyError(error) };
  await audit(on ? "TEACHER_PROFILE_VERIFIED" : "TEACHER_PROFILE_UNVERIFIED", "teacher_profiles", id, id, {});
  revalidate(id);
  return { ok: true, message: on ? "Profil terverifikasi dan tampil publik." : "Profil disembunyikan dari publik." };
}
