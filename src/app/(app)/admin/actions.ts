"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { hasRole, requireRole } from "@/lib/auth";
import { friendlyError, type ActionState } from "@/lib/errors";
import { settingNumber } from "@/lib/settings";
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
  if (!schedule.length) return { error: "Isi minimal satu hari & jam pertemuan" };
  const capacity = Number(fd.get("capacity") ?? 8);
  // Harga kosong → harga bawaan per pertemuan × jumlah sesi (default: jumlah sesi level)
  let price = Number(fd.get("price_idr") || NaN);
  if (!Number.isFinite(price)) {
    const [{ data: lvl }, perSession] = await Promise.all([
      sb.from("levels").select("session_count").eq("id", String(fd.get("level_id"))).single(), settingNumber(sb, "pricing.group_per_session", 50000),
    ]);
    price = perSession * (Number(fd.get("session_count")) || lvl?.session_count || 0);
  }
  const { data: product, error: pErr } = await sb.from("products").insert({
    kind: "group_class", name: String(fd.get("title")), price_idr: price, level_id: String(fd.get("level_id")),
  }).select("id").single();
  if (pErr) return { error: friendlyError(pErr) };
  const { data: cls, error } = await sb.from("classes").insert({
    title: String(fd.get("title")), level_id: String(fd.get("level_id")), format: "group",
    segment: String(fd.get("segment")), learning_group: String(fd.get("learning_group") ?? "") || null, teacher_id: String(fd.get("teacher_id")),
    capacity, min_quota: Number(fd.get("min_quota") ?? 4), schedule, starts_on: String(fd.get("starts_on")),
    // Jumlah sesi kosong → mengikuti default level; tanggal selesai dihitung DB dari jadwal + jumlah sesi
    session_count: Number(fd.get("session_count")) || null,
    price_product_id: product.id, created_by: v.userId,
  }).select("id").single();
  if (error) {
    await sb.from("products").delete().eq("id", product.id);
    return { error: friendlyError(error) };
  }
  await sb.from("products").update({ class_id: cls.id }).eq("id", product.id);
  redirect(`/admin/kelas/${cls.id}`);
}

/** Kelas privat instansi/perusahaan: jadwal tetap, N sesi, kode gabung, tagihan manual. */
export async function createPrivateClass(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const sb = await createClient();
  const schedule = fd.getAll("weekday").map((d, i) => ({
    weekday: Number(d), time: String(fd.getAll("time")[i]), minutes: Number(fd.getAll("minutes")[i] ?? 90),
  })).filter((s) => s.time);
  if (!schedule.length) return { error: "Isi minimal satu hari & jam pertemuan" };
  const { data: id, error } = await sb.rpc("rpc_admin_create_private_class", {
    p_title: String(fd.get("title") ?? "").trim(), p_level: String(fd.get("level_id")), p_teacher: String(fd.get("teacher_id")),
    p_client: String(fd.get("client_name") ?? "").trim(), p_capacity: Number(fd.get("capacity") ?? 10),
    p_segment: String(fd.get("segment")), p_group: String(fd.get("learning_group") ?? "") || null,
    p_schedule: schedule, p_starts: String(fd.get("starts_on")), p_count: Number(fd.get("session_count") ?? 8),
    p_contract_note: String(fd.get("contract_note") ?? "") || null,
  });
  if (error) return { error: friendlyError(error) };
  redirect(`/admin/kelas/${id}`);
}

/** Kode gabung baru (kode lama tidak berlaku). */
export async function regenerateJoinCode(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const sb = await createClient();
  const id = String(fd.get("class_id"));
  const { error } = await sb.rpc("rpc_regenerate_join_code", { p_class: id });
  if (error) return { error: friendlyError(error) };
  revalidatePath(`/admin/kelas/${id}`);
  return { ok: true, message: "Kode gabung baru dibuat." };
}

/** Materi sesi per kelas (salinan template level yang bisa disesuaikan). */
export async function saveClassSessionPlan(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const sb = await createClient();
  const id = String(fd.get("class_id"));
  const { data: planId, error } = await sb.rpc("rpc_save_class_session_plan", {
    p_class: id, p_seq: Number(fd.get("seq")), p_title: String(fd.get("title") ?? "").trim(),
    p_summary: String(fd.get("summary") ?? "").trim() || null, p_objectives: String(fd.get("objectives") ?? "").trim() || null,
    p_body: String(fd.get("body") ?? "") || null, p_lessons: fd.getAll("lesson_ids").map(String),
  });
  if (error) return { error: friendlyError(error) };
  if (planId && fd.has("topics_present")) {
    const { error: tErr } = await sb.rpc("rpc_set_plan_topics", { p_scope: "class", p_plan: planId, p_topics: fd.getAll("topic_ids").map(String) });
    if (tErr) return { error: friendlyError(tErr) };
  }
  revalidatePath(`/admin/kelas/${id}`);
  return ok(`Materi sesi ${fd.get("seq")} disimpan untuk kelas ini.`);
}
export async function resetClassSessionPlans(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  return rpc("rpc_reset_class_session_plans", { p_class: String(fd.get("class_id")) }, `/admin/kelas/${fd.get("class_id")}`);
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
/** Pembayaran manual: tandai transfer sudah diterima → peserta aktif di kelas (aturan di rpc_confirm_manual_payment). */
export async function confirmManualPayment(_: ActionState, fd: FormData): Promise<ActionState> {
  return rpc("rpc_confirm_manual_payment", { p_order: String(fd.get("order_id")), p_note: String(fd.get("note") ?? "") || null }, "/admin/keuangan");
}
/** Privat 1-1 dari order lunas: tetapkan pengajar & jadwal; sesi dibuat sesuai jumlah pertemuan kelas. */
/** Trial: admin memindahkan jadwal (juga untuk transfer yang terlambat). Waktu formulir = WIB. */
export async function adminRescheduleTrial(_: ActionState, fd: FormData): Promise<ActionState> {
  const at = String(fd.get("start_at") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at)) return { error: "Isi tanggal dan jam" };
  return rpc("rpc_reschedule_trial", { p_trial: String(fd.get("trial_id")), p_start: `${at}:00+07:00`, p_teacher: String(fd.get("teacher_id") ?? "") || null }, "/admin/trial");
}
export async function adminCancelTrial(_: ActionState, fd: FormData): Promise<ActionState> {
  return rpc("rpc_cancel_trial", { p_trial: String(fd.get("trial_id")), p_reason: String(fd.get("reason") ?? "") }, "/admin/trial");
}

export async function openPrivateClass(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const sb = await createClient();
  const schedule = fd.getAll("weekday").map((d, i) => ({
    weekday: Number(d), time: String(fd.getAll("time")[i]), minutes: Number(fd.getAll("minutes")[i] ?? 60),
  })).filter((s) => s.time);
  const { data: id, error } = await sb.rpc("rpc_admin_open_private_class", {
    p_order: String(fd.get("order_id")), p_teacher: String(fd.get("teacher_id")), p_schedule: schedule, p_starts: String(fd.get("starts_on") ?? "") || null,
  });
  if (error) return { error: friendlyError(error) };
  redirect(`/admin/kelas/${id}`);
}
export async function requestRefund(_: ActionState, fd: FormData): Promise<ActionState> {
  return rpc("rpc_request_refund", { p_order: String(fd.get("order_id")), p_amount: Number(fd.get("amount")), p_reason: String(fd.get("reason")) }, "/admin/keuangan");
}
export async function decideRefund(_: ActionState, fd: FormData): Promise<ActionState> {
  return rpc("rpc_decide_refund", { p_refund: String(fd.get("refund_id")), p_approve: fd.get("approve") === "1" }, "/admin/keuangan");
}
export async function executeRefund(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("finance");
  const sb = await createClient();
  const { data: r } = await sb.from("refunds").select("id, amount_idr, status, orders(gateway, gateway_ref)").eq("id", String(fd.get("refund_id"))).single();
  if (!r || r.status !== "approved") return { error: "Refund belum disetujui" };
  try {
    const o = r.orders as unknown as { gateway: string; gateway_ref: string };
    // Order manual: dana dikembalikan lewat transfer di luar sistem, di sini hanya dicatat
    const res = o.gateway === "manual" ? { id: `manual-refund-${r.id}` } : await createRefund(o.gateway_ref, r.amount_idr, r.id);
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
/** Atribut paket privat dinamis dari form (jenis, maks peserta, durasi, segmen, program). */
function pkgAttrs(fd: FormData): Record<string, unknown> {
  const seg = String(fd.get("segment") ?? "");
  const aud = String(fd.get("audience") ?? "individual");
  return {
    audience: ["individual", "family", "corporate"].includes(aud) ? aud : "individual",
    max_participants: Math.min(100, Math.max(1, Number(fd.get("max_participants") || 1))),
    session_minutes: Number(fd.get("session_minutes")) || null,
    segment: ["child", "minor", "adult"].includes(seg) ? seg : null,
    program_id: String(fd.get("program_id") ?? "") || null,
  };
}

export async function createProduct(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("admin");
  const sb = await createClient();
  const credits = Number(fd.get("credits") ?? 0);
  const { error } = await sb.from("products").insert({
    kind: "private_credits", name: String(fd.get("name")), credits, validity_days: Number(fd.get("validity_days") ?? 90), price_idr: Number(fd.get("price_idr")),
    description: String(fd.get("description") ?? "") || null, ...pkgAttrs(fd),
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
  if (fd.has("audience")) Object.assign(patch, pkgAttrs(fd));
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
      const { error: sErr } = await sb.rpc("rpc_update_class_schedule", {
        p_class: id, p_schedule: schedule, p_starts: str(fd, "starts_on"), p_ends: optStr(fd, "ends_on"),
        p_count: Number(fd.get("session_count")) || null,
      });
      if (sErr) return { error: friendlyError(sErr) };
    }
  }
  await audited("CLASS_UPDATED", "classes", id, patch);
  revalidatePath(`/admin/kelas/${id}`);
  revalidatePath("/admin/kelas");
  return ok(locked ? "Judul tersimpan (jadwal & kapasitas terkunci karena kelas sudah berjalan)." : "Kelas diperbarui; sesi mendatang disusun ulang dari jadwal baru.");
}
