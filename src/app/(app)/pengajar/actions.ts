"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { friendlyError, type ActionState } from "@/lib/errors";

const rpc = async (fn: string, args: Record<string, unknown>, path?: string): Promise<ActionState> => {
  const sb = await createClient();
  const { error } = await sb.rpc(fn, args);
  if (error) return { error: friendlyError(error) };
  if (path) revalidatePath(path);
  return { ok: true, message: "Tersimpan." };
};

export async function markAttendance(_: ActionState, fd: FormData): Promise<ActionState> {
  // Presensi + nilai 1–5 + catatan per peserta dalam satu RPC (pengganti setoran audio)
  const session = String(fd.get("session_id"));
  const sb = await createClient();
  const rows = [...fd.entries()].filter(([k]) => k.startsWith("att:")).map(([k, val]) => {
    const uid = k.slice(4);
    const score = String(fd.get(`score:${uid}`) ?? "");
    return { user_id: uid, status: String(val), score: score ? Number(score) : null, note: String(fd.get(`note:${uid}`) ?? "").trim() || null };
  });
  const { error } = await sb.rpc("rpc_save_session_assessment", { p_session: session, p_rows: rows });
  if (error) return { error: friendlyError(error) };
  revalidatePath(`/pengajar/sesi/${session}`);
  return { ok: true, message: "Presensi & nilai tersimpan." };
}

export async function completeSession(_: ActionState, fd: FormData): Promise<ActionState> {
  return rpc("rpc_complete_session", { p_session: String(fd.get("session_id")), p_notes: String(fd.get("notes") ?? ""), p_assignment_note: String(fd.get("assignment_note") ?? "") || null }, `/pengajar/sesi/${fd.get("session_id")}`);
}

export async function setMeetingLink(_: ActionState, fd: FormData): Promise<ActionState> {
  return rpc("rpc_set_meeting_link", { p_session: String(fd.get("session_id")), p_join_url: String(fd.get("join_url")), p_host_url: String(fd.get("host_url") ?? "") || null }, `/pengajar/sesi/${fd.get("session_id")}`);
}

/** Link Zoom tetap pengajar; trial yang sudah terjadwal ikut memakai link baru. */
export async function setMeetingRoom(_: ActionState, fd: FormData): Promise<ActionState> {
  return rpc("rpc_set_meeting_room", { p_join_url: String(fd.get("join_url") ?? "").trim() }, "/pengajar/ketersediaan");
}

/** Hasil trial: kehadiran, saran kelas, dan catatan (tanpa skor). Pilihan jadwal "kelas:<id>" | "group" | "private". */
export async function submitTrialResult(_: ActionState, fd: FormData): Promise<ActionState> {
  const choice = String(fd.get("choice") ?? "group");
  return rpc("rpc_submit_trial_result", {
    p_trial: String(fd.get("trial_id")), p_present: fd.get("present") === "1", p_level: String(fd.get("level_id") ?? "") || null,
    p_class: choice.startsWith("kelas:") ? choice.slice(6) : null, p_format: choice === "private" ? "private" : "group", p_note: String(fd.get("note") ?? ""),
  }, "/pengajar");
}

export async function createAssignment(_: ActionState, fd: FormData): Promise<ActionState> {
  return rpc("rpc_create_assignment", {
    p_class: String(fd.get("class_id")), p_title: String(fd.get("title")), p_instructions: String(fd.get("instructions") ?? ""),
    p_due: fd.get("due_at") ? new Date(String(fd.get("due_at"))).toISOString() : null,
    p_session: (fd.get("session_id") as string) || null, p_max_seconds: Number(fd.get("max_minutes") ?? 5) * 60,
  }, "/pengajar");
}

export async function postAnnouncement(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireRole("teacher", "admin");
  const sb = await createClient();
  const { error } = await sb.from("announcements").insert({ class_id: String(fd.get("class_id")), author_id: v.userId, title: String(fd.get("title")), body: String(fd.get("body")) });
  if (error) return { error: friendlyError(error) };
  return { ok: true, message: "Pengumuman terkirim." };
}

/** FR-STR-07: skor rubrik per kompetensi, komentar bertanda waktu, balasan audio, status akhir. */
export async function reviewSubmission(input: {
  submissionId: string; outcome: "accepted" | "needs_redo"; summary: string;
  scores: Record<string, number>; annotations: { timestamp_ms: number; comment?: string; audio_path?: string }[];
}): Promise<string | undefined> {
  const sb = await createClient();
  const { error } = await sb.rpc("rpc_review_submission", {
    p_submission: input.submissionId, p_outcome: input.outcome, p_summary: input.summary, p_scores: input.scores, p_annotations: input.annotations,
  });
  if (error) return friendlyError(error);
  revalidatePath("/pengajar");
}

export async function scorePlacement(_: ActionState, fd: FormData): Promise<ActionState> {
  const scores: Record<string, number> = {};
  for (const [k, val] of fd.entries()) if (k.startsWith("score:") && val) scores[k.slice(6)] = Number(val);
  const testId = String(fd.get("test_id"));
  const r = await rpc("rpc_score_placement", { p_test: testId, p_level: String(fd.get("level_id")), p_scores: scores, p_notes: String(fd.get("notes") ?? "") });
  if (r?.error) return r;
  // Rekomendasi kelas (0027): kelas kelompok terbuka di level tsb., atau privat
  const choice = String(fd.get("class_choice") ?? "");
  if (choice) {
    const rc = await rpc("rpc_recommend_placement_class", { p_test: testId, p_class: choice === "private" ? null : choice, p_format: choice === "private" ? "private" : "group" });
    if (rc?.error) return { error: `Level tersimpan, tetapi rekomendasi kelas gagal: ${rc.error}` };
  }
  redirect("/pengajar?ok=placement");
}

export async function assignExam(_: ActionState, fd: FormData): Promise<ActionState> {
  const learners = fd.getAll("learner").map(String);
  if (!learners.length) return { error: "Pilih peserta" };
  return rpc("rpc_assign_level_exam", { p_class: String(fd.get("class_id")), p_learners: learners, p_due: new Date(String(fd.get("due_at"))).toISOString(), p_instructions: String(fd.get("instructions") ?? "") }, `/pengajar/kelas/${fd.get("class_id")}`);
}

/** Penilaian kompetensi langsung di sesi (tanpa rekaman): praktik, hafalan, pemahaman, atau bab tajwid. */
export async function scoreLive(_: ActionState, fd: FormData): Promise<ActionState> {
  const scores = Object.fromEntries([...fd.entries()].filter(([k, v]) => k.startsWith("c:") && String(v)).map(([k, v]) => [k.slice(2), Number(v)]));
  if (!Object.keys(scores).length) return { error: "Isi minimal satu skor" };
  return rpc("rpc_score_live", { p_session: String(fd.get("session_id")), p_learner: String(fd.get("learner_id")), p_scores: scores }, `/pengajar/kelas/${fd.get("class_id")}`);
}

/** Uji capaian langsung (mis. 8 dari 10 benar); hasil terbaru per bidang yang berlaku. */
export async function recordOutcome(_: ActionState, fd: FormData): Promise<ActionState> {
  const correct = String(fd.get("correct") ?? "");
  const okVal = String(fd.get("ok") ?? "");
  return rpc("rpc_record_outcome_check", {
    p_class: String(fd.get("class_id")), p_learner: String(fd.get("learner_id")), p_key: String(fd.get("key")),
    p_correct: correct === "" ? null : Number(correct), p_ok: okVal === "" ? null : okVal === "1", p_note: String(fd.get("note") ?? ""),
  }, `/pengajar/kelas/${fd.get("class_id")}`);
}

/** Semua capaian lulus → antrean persetujuan pengawas mutu. */
export async function submitCompletion(_: ActionState, fd: FormData): Promise<ActionState> {
  return rpc("rpc_submit_level_completion", { p_class: String(fd.get("class_id")), p_learner: String(fd.get("learner_id")) }, `/pengajar/kelas/${fd.get("class_id")}`);
}

export async function addTeacherNote(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireRole("teacher");
  const sb = await createClient();
  const { error } = await sb.from("teacher_notes").insert({
    teacher_id: v.userId, learner_id: String(fd.get("learner_id")), class_id: String(fd.get("class_id")),
    body: String(fd.get("body")), shared_with_guardian: fd.get("shared") === "on",
  });
  if (error) return { error: friendlyError(error) };
  revalidatePath(`/pengajar/kelas/${fd.get("class_id")}`);
  return { ok: true, message: "Catatan tersimpan." };
}

export async function addAvailability(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireRole("teacher");
  const sb = await createClient();
  const { error } = await sb.from("teacher_availability").insert({
    teacher_id: v.userId, weekday: Number(fd.get("weekday")), start_time: String(fd.get("start_time")), end_time: String(fd.get("end_time")), timezone: v.profile.timezone,
  });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/pengajar/ketersediaan");
  return { ok: true, message: "Slot ditambahkan." };
}

export async function removeAvailability(fd: FormData) {
  const sb = await createClient();
  await sb.from("teacher_availability").delete().eq("id", String(fd.get("id")));
  revalidatePath("/pengajar/ketersediaan");
}

export async function addTimeOff(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireRole("teacher");
  const sb = await createClient();
  const from = new Date(String(fd.get("from"))).toISOString();
  const to = new Date(String(fd.get("to"))).toISOString();
  const { error } = await sb.from("teacher_time_off").insert({ teacher_id: v.userId, period: `[${from},${to})`, reason: String(fd.get("reason") ?? "") || null });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/pengajar/ketersediaan");
  return { ok: true, message: "Cuti dicatat." };
}

export async function honorReview(_: ActionState, fd: FormData): Promise<ActionState> {
  return rpc("rpc_honor_transition", { p_statement: String(fd.get("statement_id")), p_to: String(fd.get("to")), p_note: String(fd.get("note") ?? "") || null }, "/pengajar/honor");
}

export async function cancelAsTeacher(_: ActionState, fd: FormData): Promise<ActionState> {
  return rpc("rpc_cancel_booking", { p_booking: String(fd.get("booking_id")), p_reason: String(fd.get("reason") ?? "Dibatalkan pengajar") }, "/pengajar");
}
