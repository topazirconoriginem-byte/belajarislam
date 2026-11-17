"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { hasRole, requireRole } from "@/lib/auth";
import { friendlyError, type ActionState } from "@/lib/errors";
import { createRefund } from "@/lib/integrations/xendit";

const ok = (message = "Tersimpan."): ActionState => ({ ok: true, message });
const rpc = async (fn: string, args: Record<string, unknown>, path: string): Promise<ActionState> => {
  const sb = await createClient();
  const { error } = await sb.rpc(fn, args);
  if (error) return { error: friendlyError(error) };
  revalidatePath(path);
  return ok();
};

// ---------------------------------------------------------------------------
// Kelas (FR-CLS-02..07, FR-ADM-02)
// ---------------------------------------------------------------------------
export async function createClass(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireRole("admin");
  const sb = await createClient();
  const schedule = fd.getAll("weekday").map((d, i) => ({
    weekday: Number(d), time: String(fd.getAll("time")[i]), minutes: Number(fd.getAll("minutes")[i] ?? 90),
  })).filter((s) => s.time);
  const capacity = Number(fd.get("capacity") ?? 8);
  const { data: product, error: pErr } = await sb.from("products").insert({
    kind: "group_class", name: String(fd.get("title")), price_idr: Number(fd.get("price_idr") ?? 0), level_id: String(fd.get("level_id")),
  }).select("id").single();
  if (pErr) return { error: friendlyError(pErr) };
  const { data: cls, error } = await sb.from("classes").insert({
    title: String(fd.get("title")), level_id: String(fd.get("level_id")), format: "group",
    segment: String(fd.get("segment")), learning_group: String(fd.get("learning_group")), teacher_id: String(fd.get("teacher_id")),
    capacity, min_quota: Number(fd.get("min_quota") ?? 5), schedule, starts_on: String(fd.get("starts_on")), ends_on: String(fd.get("ends_on")),
    price_product_id: product.id, created_by: v.userId,
  }).select("id").single();
  if (error) {
    await sb.from("products").delete().eq("id", product.id);
    return { error: friendlyError(error) };
  }
  await sb.from("products").update({ class_id: cls.id }).eq("id", product.id);
  redirect(`/admin/kelas/${cls.id}`);
}

export async function setClassStatus(_: ActionState, fd: FormData): Promise<ActionState> {
  return rpc("rpc_set_class_status", { p_class: String(fd.get("class_id")), p_status: String(fd.get("status")), p_reason: String(fd.get("reason") ?? "") || null }, `/admin/kelas/${fd.get("class_id")}`);
}
export async function adminEnroll(_: ActionState, fd: FormData): Promise<ActionState> {
  const sb = await createClient();
  const email = String(fd.get("email")).trim().toLowerCase();
  const { data: p } = await sb.from("profiles").select("id").eq("email", email).maybeSingle();
  if (!p) return { error: "Pengguna dengan email tersebut tidak ditemukan" };
  return rpc("rpc_admin_enroll", { p_class: String(fd.get("class_id")), p_learner: p.id, p_reason: String(fd.get("reason")) }, `/admin/kelas/${fd.get("class_id")}`);
}
export async function transferMember(_: ActionState, fd: FormData): Promise<ActionState> {
  return rpc("rpc_transfer_member", { p_member: String(fd.get("member_id")), p_to_class: String(fd.get("to_class")), p_reason: String(fd.get("reason")) }, `/admin/kelas/${fd.get("class_id")}`);
}
export async function substitute(_: ActionState, fd: FormData): Promise<ActionState> {
  return rpc("rpc_substitute_teacher", { p_session: String(fd.get("session_id")), p_teacher: String(fd.get("teacher_id")), p_reason: String(fd.get("reason")) }, `/admin/kelas/${fd.get("class_id")}`);
}
export async function addHoliday(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const sb = await createClient();
  const { error } = await sb.from("holidays").upsert({ day: String(fd.get("day")), name: String(fd.get("name")) });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/admin/kelas");
  return ok();
}

// ---------------------------------------------------------------------------
// Pengguna & pengajar (FR-ADM-01, FR-TA-02, FR-TCH-07)
// ---------------------------------------------------------------------------
export async function grantRole(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireRole("admin");
  const sb = await createClient();
  const userId = String(fd.get("user_id"));
  const role = String(fd.get("role"));
  const { error } = await sb.from("user_roles").insert({ user_id: userId, role, granted_by: v.userId });
  if (error) return { error: friendlyError(error) };
  await sb.rpc("log_audit", { p_action: "ROLE_GRANTED", p_entity: "user_roles", p_entity_id: userId, p_subject: userId, p_metadata: { role } });
  if (role === "teacher") {
    const { data: p } = await sb.from("profiles").select("full_name").eq("id", userId).single();
    await sb.from("teacher_profiles").upsert({ user_id: userId, display_name: p?.full_name ?? "Pengajar", status: "candidate" }, { onConflict: "user_id", ignoreDuplicates: true });
  }
  revalidatePath("/admin/pengguna");
  return ok("Peran ditambahkan.");
}

export async function updateTeacher(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireRole("admin");
  const sb = await createClient();
  const userId = String(fd.get("user_id"));
  const trained = fd.get("safeguarding") === "on";
  const { error } = await sb.from("teacher_profiles").update({
    status: String(fd.get("status")),
    supervisor_id: (fd.get("supervisor_id") as string) || null,
    can_teach_minors: trained,
    safeguarding_trained_at: trained ? new Date().toISOString() : null,
    profile_verified_at: fd.get("verified") === "on" ? new Date().toISOString() : null,
    profile_verified_by: fd.get("verified") === "on" ? v.userId : null,
  }).eq("user_id", userId);
  if (error) return { error: friendlyError(error) };
  await sb.rpc("log_audit", { p_action: "TEACHER_UPDATED", p_entity: "teacher_profiles", p_entity_id: userId, p_subject: userId, p_metadata: { status: fd.get("status") } });
  revalidatePath("/admin/pengguna");
  return ok();
}

/** Nonaktifkan akun (mis. penonaktifan sementara pengajar saat investigasi, §11.3). */
export async function setUserStatus(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const userId = String(fd.get("user_id"));
  const status = String(fd.get("status"));
  const admin = createAdminClient();
  const { error } = await admin.from("profiles").update({ status }).eq("id", userId);
  if (error) return { error: friendlyError(error) };
  await admin.auth.admin.updateUserById(userId, { ban_duration: status === "active" ? "none" : "876000h" });
  const sb = await createClient();
  await sb.rpc("log_audit", { p_action: "USER_STATUS_CHANGED", p_entity: "profiles", p_entity_id: userId, p_subject: userId, p_metadata: { status, reason: fd.get("reason") } });
  revalidatePath("/admin/pengguna");
  return ok();
}

// ---------------------------------------------------------------------------
// Konten (FR-CLS-01, §13.2)
// ---------------------------------------------------------------------------
export async function createContent(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin", "content_reviewer");
  const sb = await createClient();
  const kind = String(fd.get("entity"));
  let res;
  if (kind === "program") res = await sb.from("programs").insert({ slug: String(fd.get("slug")), title: String(fd.get("title")), summary: String(fd.get("summary") ?? "") });
  else if (kind === "level") res = await sb.from("levels").insert({ program_id: String(fd.get("program_id")), number: Number(fd.get("number")), title: String(fd.get("title")), focus: String(fd.get("focus") ?? ""), duration_weeks: Number(fd.get("duration_weeks") ?? 10) });
  else if (kind === "module") res = await sb.from("modules").insert({ level_id: String(fd.get("level_id")), title: String(fd.get("title")), sort_order: Number(fd.get("sort_order") ?? 0) });
  else if (kind === "lesson") {
    const range = fd.get("surah") ? { surah: Number(fd.get("surah")), from: Number(fd.get("from")), to: Number(fd.get("to")) } : null;
    res = await sb.from("lessons").insert({
      module_id: String(fd.get("module_id")), title: String(fd.get("title")), kind: String(fd.get("kind")), label: String(fd.get("label")),
      body_md: String(fd.get("body_md") ?? "") || null, quran_range: range, est_minutes: Number(fd.get("est_minutes") ?? 7), sort_order: Number(fd.get("sort_order") ?? 0),
    });
  }
  if (res?.error) return { error: friendlyError(res.error) };
  revalidatePath("/admin/konten");
  return ok("Dibuat sebagai draf.");
}

/** Program/level/modul: terbitkan (materi lesson tetap butuh alur review). */
export async function publishContainer(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const sb = await createClient();
  const table = String(fd.get("table"));
  if (!["programs", "levels", "modules"].includes(table)) return { error: "Tidak valid" };
  const { error } = await sb.from(table).update({ status: String(fd.get("status")) }).eq("id", String(fd.get("id")));
  if (error) return { error: friendlyError(error) };
  revalidatePath("/admin/konten");
  return ok();
}

export async function setLevelCompetencies(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin", "content_reviewer");
  const sb = await createClient();
  const level = String(fd.get("level_id"));
  const chosen = fd.getAll("competency").map(String);
  await sb.from("level_competencies").delete().eq("level_id", level);
  if (chosen.length) {
    const { error } = await sb.from("level_competencies").insert(chosen.map((c) => ({ level_id: level, competency_id: c, required: true, min_score: Number(fd.get("min_score") ?? 3) })));
    if (error) return { error: friendlyError(error) };
  }
  revalidatePath("/admin/konten");
  return ok("Rubrik level diperbarui.");
}

export async function contentReview(_: ActionState, fd: FormData): Promise<ActionState> {
  return rpc("rpc_review_lesson", { p_lesson: String(fd.get("lesson_id")), p_action: String(fd.get("action")) }, "/admin/konten");
}

// ---------------------------------------------------------------------------
// Kebijakan (FR-ADM-05)
// ---------------------------------------------------------------------------
export async function updateSetting(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireRole("admin");
  const sb = await createClient();
  let value: unknown;
  const raw = String(fd.get("value") ?? "");
  const format = String(fd.get("format") ?? "json");
  if (format === "list") {
    const nums = raw.split(",").map((x) => Number(x.trim())).filter((n) => Number.isFinite(n) && n > 0);
    if (!nums.length) return { error: "Isi minimal satu angka, pisahkan dengan koma" };
    value = [...new Set(nums)].sort((a, b) => a - b);
  } else if (format === "number") {
    value = Number(raw);
    if (!Number.isFinite(value as number)) return { error: "Nilai harus angka" };
  } else if (format === "boolean") {
    value = fd.get("value") === "on";
  } else if (format === "text") {
    value = raw;
  } else {
    if (!hasRole(v, "super_admin")) return { error: "Hanya super admin yang boleh mengubah nilai JSON mentah" };
    try { value = JSON.parse(raw); } catch { return { error: "Nilai harus JSON valid (angka, true/false, \"teks\", atau objek)" }; }
  }
  const key = String(fd.get("key"));
  if (key === "group_class.max_capacity" && Number(value) > 10) return { error: "Batas keras kapasitas adalah 10 (§5.3)" };
  const { error } = await sb.from("policy_settings").update({ value, updated_by: v.userId, updated_at: new Date().toISOString() }).eq("key", key);
  if (error) return { error: friendlyError(error) };
  await sb.rpc("log_audit", { p_action: "POLICY_CHANGED", p_entity: "policy_settings", p_entity_id: key, p_subject: null, p_metadata: { value } });
  revalidatePath("/admin/pengaturan");
  revalidatePath("/admin/katalog");
  return ok();
}

// ---------------------------------------------------------------------------
// Keuangan: refund maker-checker, honor, produk (FR-PAY-07, FR-HON)
// ---------------------------------------------------------------------------
export async function requestRefund(_: ActionState, fd: FormData): Promise<ActionState> {
  return rpc("rpc_request_refund", { p_order: String(fd.get("order_id")), p_amount: Number(fd.get("amount")), p_reason: String(fd.get("reason")) }, "/admin/keuangan");
}
export async function decideRefund(_: ActionState, fd: FormData): Promise<ActionState> {
  return rpc("rpc_decide_refund", { p_refund: String(fd.get("refund_id")), p_approve: fd.get("approve") === "1" }, "/admin/keuangan");
}
export async function executeRefund(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("finance");
  const sb = await createClient();
  const { data: r } = await sb.from("refunds").select("id, amount_idr, status, orders(gateway_ref)").eq("id", String(fd.get("refund_id"))).single();
  if (!r || r.status !== "approved") return { error: "Refund belum disetujui" };
  try {
    const res = await createRefund((r.orders as unknown as { gateway_ref: string }).gateway_ref, r.amount_idr, r.id);
    return rpc("rpc_mark_refund_executed", { p_refund: r.id, p_gateway_ref: res.id }, "/admin/keuangan");
  } catch (e) {
    return { error: `Gateway menolak refund: ${String(e).slice(0, 200)}` };
  }
}
export async function generateHonor(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("finance", "admin");
  const sb = await createClient();
  const month = `${fd.get("month")}-01`;
  const { data: teachers } = await sb.from("teacher_profiles").select("user_id").in("status", ["active", "on_leave"]);
  for (const t of teachers ?? []) {
    const { error } = await sb.rpc("fn_generate_honor_statement", { p_teacher: t.user_id, p_month: month });
    if (error && !/LOCKED/.test(error.message)) return { error: friendlyError(error) };
  }
  revalidatePath("/admin/keuangan");
  return ok(`Draf honor ${fd.get("month")} dibuat untuk ${teachers?.length ?? 0} pengajar.`);
}
export async function honorTransition(_: ActionState, fd: FormData): Promise<ActionState> {
  return rpc("rpc_honor_transition", { p_statement: String(fd.get("statement_id")), p_to: String(fd.get("to")), p_paid_ref: String(fd.get("paid_ref") ?? "") || null }, "/admin/keuangan");
}
export async function honorAdjust(_: ActionState, fd: FormData): Promise<ActionState> {
  return rpc("rpc_honor_adjust", { p_statement: String(fd.get("statement_id")), p_amount: Number(fd.get("amount")), p_reason: String(fd.get("reason")) }, "/admin/keuangan");
}
export async function honorAdjustApprove(_: ActionState, fd: FormData): Promise<ActionState> {
  return rpc("rpc_honor_adjust_approve", { p_adjustment: String(fd.get("adjustment_id")) }, "/admin/keuangan");
}
export async function createProduct(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const sb = await createClient();
  const credits = Number(fd.get("credits") ?? 0);
  const { error } = await sb.from("products").insert({
    kind: "private_credits", name: String(fd.get("name")), credits, validity_days: Number(fd.get("validity_days") ?? 90), price_idr: Number(fd.get("price_idr")),
  });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/admin/keuangan");
  return ok();
}
export async function createPromo(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin", "finance");
  const sb = await createClient();
  const pct = Number(fd.get("percent_off") || 0);
  const amt = Number(fd.get("amount_off") || 0);
  const { error } = await sb.from("promo_codes").insert({
    code: String(fd.get("code")).toUpperCase(), percent_off: pct || null, amount_off: amt || null,
    quota: Number(fd.get("quota") || 0) || null, valid_until: fd.get("valid_until") ? new Date(String(fd.get("valid_until"))).toISOString() : null,
  });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/admin/keuangan");
  return ok("Kode promo dibuat.");
}

// ---------------------------------------------------------------------------
// Katalog yang bisa dikustom admin (program, level, kelas, paket, promo)
// ---------------------------------------------------------------------------
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const optStr = (fd: FormData, k: string) => str(fd, k) || null;
async function audited(action: string, entity: string, id: string, meta: Record<string, unknown>) {
  const sb = await createClient();
  await sb.rpc("log_audit", { p_action: action, p_entity: entity, p_entity_id: id, p_subject: null, p_metadata: meta });
}

export async function updateProgram(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const sb = await createClient();
  const id = str(fd, "id");
  const patch = { title: str(fd, "title"), summary: optStr(fd, "summary"), description: optStr(fd, "description"), sort_order: Number(fd.get("sort_order") ?? 0), status: str(fd, "status"), updated_at: new Date().toISOString() };
  const { error } = await sb.from("programs").update(patch).eq("id", id);
  if (error) return { error: friendlyError(error) };
  await audited("PROGRAM_UPDATED", "programs", id, patch);
  revalidatePath("/admin/katalog");
  revalidatePath("/program");
  return ok();
}

export async function updateLevel(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const sb = await createClient();
  const id = str(fd, "id");
  const patch = {
    title: str(fd, "title"), focus: optStr(fd, "focus"), typical_learner: optStr(fd, "typical_learner"),
    duration_weeks: Number(fd.get("duration_weeks") ?? 10), status: str(fd, "status"), updated_at: new Date().toISOString(),
  };
  const { error } = await sb.from("levels").update(patch).eq("id", id);
  if (error) return { error: friendlyError(error) };
  await audited("LEVEL_UPDATED", "levels", id, patch);
  revalidatePath("/admin/katalog");
  revalidatePath("/program");
  return ok();
}

/** Harga hanya berlaku untuk checkout berikutnya; order lama memakai harga yang sudah tersimpan. */
export async function updateProduct(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const sb = await createClient();
  const id = str(fd, "id");
  const price = Number(fd.get("price_idr"));
  if (!Number.isFinite(price) || price < 0) return { error: "Harga tidak valid" };
  const patch: Record<string, unknown> = { name: str(fd, "name"), description: optStr(fd, "description"), price_idr: price, active: fd.get("active") === "on" };
  if (fd.has("credits")) patch.credits = Number(fd.get("credits"));
  if (fd.has("validity_days")) patch.validity_days = Number(fd.get("validity_days")) || null;
  const { data: before } = await sb.from("products").select("price_idr").eq("id", id).single();
  const { error } = await sb.from("products").update(patch).eq("id", id);
  if (error) return { error: friendlyError(error) };
  await audited("PRODUCT_UPDATED", "products", id, { ...patch, old_price_idr: before?.price_idr });
  revalidatePath("/admin/katalog");
  revalidatePath("/program");
  return ok("Tersimpan. Harga baru berlaku untuk checkout berikutnya.");
}

export async function updatePromo(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin", "finance");
  const sb = await createClient();
  const id = str(fd, "id");
  const patch = {
    quota: Number(fd.get("quota") || 0) || null, active: fd.get("active") === "on",
    valid_until: fd.get("valid_until") ? new Date(`${fd.get("valid_until")}T23:59:59+07:00`).toISOString() : null,
  };
  const { error } = await sb.from("promo_codes").update(patch).eq("id", id);
  if (error) return { error: friendlyError(error) };
  await audited("PROMO_UPDATED", "promo_codes", id, patch);
  revalidatePath("/admin/katalog");
  return ok();
}

/** Ubah detail kelas: judul/pengajar/kapasitas/kuota/harga; jadwal lewat rpc_update_class_schedule. */
export async function updateClass(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const sb = await createClient();
  const id = str(fd, "class_id");
  const { data: c } = await sb.from("classes").select("status, teacher_id, price_product_id").eq("id", id).single();
  if (!c) return { error: "Kelas tidak ditemukan" };
  const locked = !["draft", "open", "confirmed", "not_met"].includes(c.status);
  const patch: Record<string, unknown> = { title: str(fd, "title") };
  if (!locked) {
    patch.capacity = Number(fd.get("capacity"));
    patch.min_quota = Number(fd.get("min_quota"));
    patch.teacher_id = str(fd, "teacher_id");
  } else if (str(fd, "teacher_id") !== c.teacher_id) {
    return { error: "Kelas sudah berjalan — ganti pengajar per sesi lewat substitusi" };
  }
  const { error } = await sb.from("classes").update(patch).eq("id", id);
  if (error) return { error: friendlyError(error) };
  if (c.price_product_id && fd.get("price_idr")) {
    const { error: pErr } = await sb.from("products").update({ price_idr: Number(fd.get("price_idr")), name: str(fd, "title") }).eq("id", c.price_product_id);
    if (pErr) return { error: friendlyError(pErr) };
  }
  if (fd.getAll("weekday").length) {
    const schedule = fd.getAll("weekday").map((d, i) => ({
      weekday: Number(d), time: String(fd.getAll("time")[i]), minutes: Number(fd.getAll("minutes")[i]),
    })).filter((s) => s.time);
    if (!locked) {
      const { error: sErr } = await sb.rpc("rpc_update_class_schedule", { p_class: id, p_schedule: schedule, p_starts: str(fd, "starts_on"), p_ends: str(fd, "ends_on") });
      if (sErr) return { error: friendlyError(sErr) };
    }
  }
  await audited("CLASS_UPDATED", "classes", id, patch);
  revalidatePath(`/admin/kelas/${id}`);
  revalidatePath("/admin/kelas");
  return ok(locked ? "Judul tersimpan (jadwal & kapasitas terkunci karena kelas sudah berjalan)." : "Kelas diperbarui; sesi mendatang disusun ulang dari jadwal baru.");
}
