"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { startPayment } from "@/lib/checkout";
import { friendlyError, type ActionState } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/** Pesan trial: kelas, sesi, dan tagihan dibuat sekaligus di rpc_book_trial, lalu diarahkan ke cara bayar. */
export async function bookTrial(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireViewer();
  const sb = await createClient();
  const { data: id, error } = await sb.rpc("rpc_book_trial", {
    p_program: text(fd, "program_id"), p_start: text(fd, "start_at"), p_teacher: text(fd, "teacher_id") || null,
    p_intake: { kondisi: text(fd, "kondisi"), catatan: text(fd, "catatan").slice(0, 500) },
  });
  if (error) return { error: friendlyError(error) };
  const { data: t } = await sb.from("trials").select("orders(id, number, total_idr, expires_at)").eq("id", id).single();
  const order = t?.orders as unknown as Parameters<typeof startPayment>[0] | null;
  if (!order) return { error: "Tagihan tidak ditemukan" };
  const pay = await startPayment(order, { description: "Trial kelas ilmuone", payerEmail: v.profile.email });
  if ("error" in pay) return pay;
  redirect(pay.url);
}

export async function rescheduleTrial(_: ActionState, fd: FormData): Promise<ActionState> {
  const sb = await createClient();
  const { error } = await sb.rpc("rpc_reschedule_trial", { p_trial: text(fd, "trial_id"), p_start: text(fd, "start_at"), p_teacher: text(fd, "teacher_id") || null });
  if (error) return { error: friendlyError(error) };
  redirect("/belajar/trial?ok=jadwal");
}

export async function cancelTrial(_: ActionState, fd: FormData): Promise<ActionState> {
  const sb = await createClient();
  const { error } = await sb.rpc("rpc_cancel_trial", { p_trial: text(fd, "trial_id") });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/belajar");
  redirect("/belajar/trial?ok=batal");
}
