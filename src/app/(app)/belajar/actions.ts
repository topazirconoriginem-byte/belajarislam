"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { requireViewer } from "@/lib/auth";
import { friendlyError, type ActionState } from "@/lib/errors";
import { createInvoice, paymentsSimulated } from "@/lib/integrations/xendit";
import { sendEmail, sendWhatsApp } from "@/lib/integrations/notify";
import { env } from "@/lib/env";
import { isManualPayment, settingBool } from "@/lib/settings";

// ---------------------------------------------------------------------------
// Checkout (FR-PAY-01/02/05/06)
// ---------------------------------------------------------------------------
export async function checkout(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireViewer();
  const sb = await createClient();
  const productId = String(fd.get("product_id"));
  const beneficiary = String(fd.get("beneficiary_id") || v.userId);
  const classId = (fd.get("class_id") as string) || null;
  const promo = (fd.get("promo") as string) || null;

  const { data: orderId, error } = await sb.rpc("rpc_create_order", {
    p_product: productId, p_beneficiary: beneficiary, p_class: classId, p_promo: promo,
  });
  if (error) return { error: friendlyError(error) };

  const { data: order } = await sb.from("orders").select("id, number, total_idr, expires_at").eq("id", orderId).single();
  const { data: product } = await sb.from("products").select("name").eq("id", productId).single();
  if (!order) return { error: "Order tidak ditemukan" };

  const admin = createAdminClient();
  // Gratis (beasiswa/promo 100%) atau mode simulasi `payment.bypass` (0027): order langsung lunas tanpa gateway.
  const bypass = order.total_idr > 0 && await settingBool(admin, "payment.bypass", false);
  if (order.total_idr === 0 || bypass) {
    const ref = `${bypass ? "bypass" : "free"}-${order.id}`;
    await admin.from("orders").update({ gateway_ref: ref }).eq("id", order.id);
    await admin.rpc("svc_apply_payment", { p_event_key: ref, p_payload: { bypass }, p_gateway_ref: ref, p_status: "PAID", p_method: bypass ? "BYPASS" : "FREE", p_channel: null, p_amount: order.total_idr });
    redirect(`/belajar/transaksi/${order.id}${bypass ? "?simulasi=1" : ""}`);
  }
  // Pembayaran manual: tagihan menunggu konfirmasi admin (rpc_confirm_manual_payment)
  if (await isManualPayment(admin)) {
    await admin.from("orders").update({ gateway: "manual" }).eq("id", order.id);
    redirect(`/belajar/transaksi/${order.id}`);
  }
  let invoice: { id: string; invoiceUrl: string };
  try {
    invoice = await createInvoice({
      externalId: order.id,
      amount: order.total_idr,
      payerEmail: v.profile.email,
      description: `${product?.name ?? "ilmuone — belajar ngaji online"} (${order.number})`,
      successUrl: `${env.siteUrl()}/belajar/transaksi/${order.id}`,
      failureUrl: `${env.siteUrl()}/belajar/transaksi/${order.id}?gagal=1`,
      durationSeconds: Math.max(600, Math.floor((new Date(order.expires_at!).getTime() - Date.now()) / 1000)),
    });
  } catch (e) {
    console.error(e);
    return { error: "Gateway pembayaran sedang bermasalah. Coba beberapa saat lagi." };
  }
  await admin.from("orders").update({ gateway_ref: invoice.id, checkout_url: invoice.invoiceUrl }).eq("id", order.id);
  redirect(invoice.invoiceUrl);
}

/** Mode simulasi pembayaran (lokal/preview tanpa kunci Xendit). Tertutup di produksi berkunci dan saat pembayaran manual. */
export async function simulatePayment(fd: FormData) {
  if (!paymentsSimulated() || await isManualPayment(createAdminClient())) redirect("/belajar");
  const v = await requireViewer();
  const sb = await createClient();
  const orderId = String(fd.get("order_id"));
  const { data: order } = await sb.from("orders").select("id, gateway_ref, total_idr, buyer_id").eq("id", orderId).single();
  if (!order || order.buyer_id !== v.userId) redirect("/belajar");
  const outcome = String(fd.get("outcome")) === "fail" ? "EXPIRED" : "PAID";
  await createAdminClient().rpc("svc_apply_payment", {
    p_event_key: `${order.gateway_ref}:${outcome}`, p_payload: { simulated: true }, p_gateway_ref: order.gateway_ref,
    p_status: outcome, p_method: "QRIS", p_channel: "SIMULASI", p_amount: order.total_idr,
  });
  redirect(`/belajar/transaksi/${order.id}`);
}

// ---------------------------------------------------------------------------
// Persetujuan wali — remaja daftar sendiri (§6.3 alternatif)
// ---------------------------------------------------------------------------
export async function requestGuardianConsent(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireViewer();
  if (v.profile.status !== "pending_guardian") return { error: "Akunmu tidak menunggu persetujuan wali." };
  const email = String(fd.get("guardian_email") ?? "").trim().toLowerCase();
  const phone = String(fd.get("guardian_phone") ?? "").trim() || null;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Email wali tidak valid" };
  if (email === v.profile.email?.toLowerCase()) return { error: "Gunakan email orang tua/wali, bukan emailmu sendiri" };
  const admin = createAdminClient();
  const { data: token, error } = await admin.rpc("svc_request_guardian_consent", { p_minor: v.userId, p_guardian_email: email, p_guardian_phone: phone });
  if (error) return { error: friendlyError(error) };
  const link = `${env.siteUrl()}/wali/persetujuan?token=${token}`;
  await sendEmail(email, `Permintaan persetujuan untuk ${v.profile.full_name}`,
    `<p>Assalamu'alaikum,</p><p>${v.profile.full_name} ingin belajar Al-Qur'an di ilmuone (platform belajar ngaji online) dan membutuhkan persetujuan Anda sebagai orang tua/wali (UU PDP Pasal 25).</p><p><a href="${link}">Tinjau & berikan persetujuan</a> (berlaku 7 hari).</p><p>Anda perlu masuk/daftar sebagai wali dengan email ini dan memverifikasi nomor WhatsApp.</p>`);
  if (phone) await sendWhatsApp(phone, "persetujuan_wali", [v.profile.full_name]);
  return { ok: true, message: `Permintaan terkirim ke ${email}. Akunmu aktif setelah wali menyetujui.` };
}

// ---------------------------------------------------------------------------
// Belajar mandiri, tes penempatan, setoran
// ---------------------------------------------------------------------------
export async function markLesson(lessonId: string, watchedPct: number | null, complete: boolean) {
  const sb = await createClient();
  const { data, error } = await sb.rpc("rpc_lesson_progress", { p_lesson: lessonId, p_watched_pct: watchedPct, p_mark_complete: complete });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/belajar");
  return { done: data as boolean };
}

export async function submitQuiz(quizId: string, answers: Record<string, unknown>, lessonId: string | null) {
  const sb = await createClient();
  const { data, error } = await sb.rpc("rpc_submit_quiz", { p_quiz: quizId, p_answers: answers, p_lesson: lessonId });
  if (error) return { error: friendlyError(error) };
  return { result: (data as { score_pct: number; passed: boolean; results: Record<string, { correct: boolean; explanation: string | null }> }[])[0] };
}

export async function savePlacementRecording(testId: string, passageId: string, path: string, duration: number) {
  const sb = await createClient();
  const { error } = await sb.rpc("rpc_save_placement_recording", { p_test: testId, p_passage: passageId, p_audio_path: path, p_duration: duration });
  return error ? friendlyError(error) : undefined;
}

// —— Tes penempatan percakapan (0027): dipanggil dari komponen chat, mengembalikan galat sebagai teks ——
export async function beginPlacement(programId: string): Promise<{ id?: string; error?: string }> {
  const sb = await createClient();
  const { data, error } = await sb.rpc("rpc_start_placement", { p_program: programId });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/belajar");
  return { id: data as string };
}

export async function savePlacementIntake(testId: string, intake: Record<string, string>) {
  const sb = await createClient();
  const { error } = await sb.rpc("rpc_save_placement_intake", { p_test: testId, p_intake: intake });
  return error ? friendlyError(error) : undefined;
}

export async function finishPlacement(testId: string) {
  const sb = await createClient();
  const { error } = await sb.rpc("rpc_submit_placement", { p_test: testId });
  if (error) return friendlyError(error);
  revalidatePath("/belajar");
  revalidatePath("/belajar/tes-penempatan");
}

export async function createSubmission(classId: string, assignmentId: string | null) {
  const sb = await createClient();
  const { data, error } = await sb.rpc("rpc_create_submission", { p_class: classId, p_assignment: assignmentId });
  if (error) return { error: friendlyError(error) };
  return { submission: (data as { id: string; attempt: number; max_seconds: number }[])[0] };
}

export async function finalizeSubmission(submissionId: string, path: string, mime: string, duration: number) {
  const sb = await createClient();
  const { error } = await sb.rpc("rpc_submit_recitation", { p_submission: submissionId, p_audio_path: path, p_mime: mime, p_duration: duration });
  if (error) return friendlyError(error);
  revalidatePath("/belajar");
}

export async function togglePortfolio(fd: FormData) {
  const sb = await createClient();
  await sb.from("recitation_submissions").update({ keep_as_portfolio: fd.get("keep") === "1" }).eq("id", String(fd.get("id")));
  revalidatePath(`/belajar/setoran/${fd.get("id")}`);
}

// ---------------------------------------------------------------------------
// Privat: booking & pembatalan (FR-BKG)
// ---------------------------------------------------------------------------
export async function bookPrivate(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireViewer();
  const sb = await createClient();
  const { error } = await sb.rpc("rpc_book_private", {
    p_learner: String(fd.get("learner_id") || v.userId),
    p_teacher: String(fd.get("teacher_id")),
    p_level: String(fd.get("level_id")),
    p_start: String(fd.get("start_at")),
    p_minutes: Number(fd.get("minutes") ?? 60),
    p_weeks: fd.get("recurring") === "on" ? Number(fd.get("weeks") ?? 4) : 1,
    // Paket privat (keluarga/grup): kredit dari paket ini; peserta tambahan = diri sendiri/anak yang diwakili
    p_product: String(fd.get("product_id") ?? "") || null,
    p_participants: fd.getAll("participants").map(String).filter(Boolean),
  });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/belajar/privat");
  return { ok: true, message: "Booking berhasil. Pengingat dikirim H-1 dan 1 jam sebelum sesi." };
}

export async function cancelBooking(_: ActionState, fd: FormData): Promise<ActionState> {
  const sb = await createClient();
  const { data, error } = await sb.rpc("rpc_cancel_booking", { p_booking: String(fd.get("booking_id")), p_reason: String(fd.get("reason") ?? "") || null });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/belajar/privat");
  return { ok: true, message: data === "cancelled_late" ? "Dibatalkan. Karena kurang dari 12 jam, kredit hangus sesuai kebijakan." : "Dibatalkan. Kredit dikembalikan." };
}

export async function joinWaitlist(fd: FormData) {
  const v = await requireViewer();
  const sb = await createClient();
  await sb.from("waitlist_entries").insert({ class_id: String(fd.get("class_id")), user_id: String(fd.get("learner_id") || v.userId) });
  redirect("/belajar?ok=waitlist");
}

// ---------------------------------------------------------------------------
// Pesan & survei
// ---------------------------------------------------------------------------
export async function sendMessage(_: ActionState, fd: FormData): Promise<ActionState> {
  const sb = await createClient();
  const body = String(fd.get("body") ?? "").trim();
  if (!body) return { error: "Pesan kosong" };
  const { error } = await sb.rpc("rpc_send_message", { p_learner: String(fd.get("learner_id")), p_teacher: String(fd.get("teacher_id")), p_body: body });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/pesan");
  return { ok: true };
}

export async function submitSurvey(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireViewer();
  const sb = await createClient();
  const { error } = await sb.from("satisfaction_surveys").insert({
    user_id: v.userId, class_id: String(fd.get("class_id")), teacher_id: String(fd.get("teacher_id")),
    trigger: String(fd.get("trigger")), rating: Number(fd.get("rating")), comment: String(fd.get("comment") ?? "") || null,
  });
  if (error) return { error: friendlyError(error) };
  return { ok: true, message: "Terima kasih atas masukannya." };
}
