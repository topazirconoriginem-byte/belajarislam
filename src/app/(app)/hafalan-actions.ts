"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireViewer } from "@/lib/auth";
import { friendlyError, type ActionState } from "@/lib/errors";

/**
 * Ubah status hafalan (PLAN Silabus Fase 3). Aturan siapa boleh apa ditegakkan di
 * rpc_set_memorization_status: peserta/orang tua hanya "proses"; lancar/mutqin oleh pengajar.
 */
export async function setMemorization(learnerId: string, itemId: string, status: string, note?: string): Promise<string | undefined> {
  await requireViewer();
  const sb = await createClient();
  const { error } = await sb.rpc("rpc_set_memorization_status", { p_learner: learnerId, p_item: itemId, p_status: status, p_note: note ?? null });
  if (error) return friendlyError(error);
  revalidatePath("/belajar/hafalan");
  revalidatePath("/wali", "layout");
  revalidatePath("/pengajar", "layout");
}

/** Versi form untuk tombol "Tandai sedang menghafal" (server component). */
export async function markMemorizing(_: ActionState, fd: FormData): Promise<ActionState> {
  const err = await setMemorization(String(fd.get("learner_id")), String(fd.get("item_id")), String(fd.get("status") ?? "proses"));
  return err ? { error: err } : { ok: true, message: "Tersimpan." };
}
