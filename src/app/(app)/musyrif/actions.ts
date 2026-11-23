"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { friendlyError, type ActionState } from "@/lib/errors";

/** FR-QA-04 / §8.3: keputusan ujian level oleh musyrif (berbeda dari penilai). */
export async function decideExam(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireRole("musyrif");
  const sb = await createClient();
  const { data, error } = await sb.rpc("rpc_decide_level_exam", {
    p_exam: String(fd.get("exam_id")), p_approve: fd.get("approve") === "1",
    p_remedial_plan: String(fd.get("remedial_plan") ?? "") || null,
    p_retake_at: fd.get("retake_at") ? new Date(String(fd.get("retake_at"))).toISOString() : null,
  });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/musyrif");
  const r = data as { passed: boolean; certificate: string | null };
  return { ok: true, message: r.passed ? `Lulus. Sertifikat ${r.certificate} terbit.` : "Belum lulus — rencana perbaikan dikirim ke peserta." };
}

export async function qaReview(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireRole("musyrif");
  const sb = await createClient();
  const { error } = await sb.from("qa_reviews").insert({
    musyrif_id: v.userId, teacher_id: String(fd.get("teacher_id")), submission_id: (fd.get("submission_id") as string) || null,
    verdict: String(fd.get("verdict")), feedback: String(fd.get("feedback") ?? "") || null,
  });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/musyrif");
  return { ok: true, message: "Umpan balik tersimpan." };
}

export async function reviewLesson(_: ActionState, fd: FormData): Promise<ActionState> {
  const sb = await createClient();
  const { error } = await sb.rpc("rpc_review_lesson", { p_lesson: String(fd.get("lesson_id")), p_action: String(fd.get("action")), p_note: String(fd.get("note") ?? "") || null });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/musyrif");
  revalidatePath("/admin/konten");
  return { ok: true, message: "Status materi diperbarui." };
}
