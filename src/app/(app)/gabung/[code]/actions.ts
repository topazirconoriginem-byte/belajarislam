"use server";
import { redirect } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, type ActionState } from "@/lib/errors";

/** Gabung kelas privat lewat kode (diri sendiri atau anak yang diwakili). */
export async function joinByCode(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireViewer();
  const sb = await createClient();
  const learner = String(fd.get("learner_id") ?? "") || null;
  const { data: classId, error } = await sb.rpc("rpc_join_private_by_code", { p_code: String(fd.get("code") ?? ""), p_learner: learner });
  if (error) return { error: friendlyError(error) };
  redirect(learner && learner !== v.userId ? `/wali/anak/${learner}` : `/belajar/kelas/${classId}`);
}
