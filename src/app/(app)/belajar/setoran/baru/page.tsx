import Link from "next/link";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, Notice, PageHeader } from "@/components/ui";
import { friendlyError } from "@/lib/errors";
import { createSubmission } from "../../actions";
import { SubmissionRecorder } from "./submission-recorder";

export default async function SetoranBaru({ searchParams }: PageProps<"/belajar/setoran/baru">) {
  const v = await requireViewer();
  const sp = await searchParams;
  const classId = String(sp.kelas ?? "");
  const asgId = typeof sp.tugas === "string" ? sp.tugas : null;
  const itemId = typeof sp.hafalan === "string" ? sp.hafalan : null;
  const sb = await createClient();
  const [{ data: asg }, { data: item }] = await Promise.all([
    asgId ? sb.from("assignments").select("title, instructions, quran_range").eq("id", asgId).maybeSingle() : Promise.resolve({ data: null }),
    itemId ? sb.from("memorization_items").select("title, text_ar, quran_range").eq("id", itemId).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  // Buat/gunakan draf di server (cek akun aktif, keanggotaan, batas setoran bebas)
  const r = await createSubmission(classId, asgId);
  const fail = (msg: string) => (<div className="mx-auto max-w-xl space-y-4"><Notice tone="danger">{msg}</Notice><Link href={itemId ? "/belajar/hafalan" : "/belajar"} className="text-brand underline">Kembali</Link></div>);
  if ("error" in r) return fail(r.error ?? "Gagal membuat setoran");
  const s = r.submission;
  // Setoran hafalan: tautkan item agar status naik otomatis saat Diterima
  if (item && itemId) {
    const { error } = await sb.rpc("rpc_link_submission_item", { p_submission: s.id, p_item: itemId });
    if (error) return fail(friendlyError(error));
  }
  const title = item ? `Setor hafalan: ${item.title}` : asg?.title ?? "Setoran bebas";
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageHeader title={title} subtitle={`Percobaan ke-${s.attempt} · maksimal ${Math.round(s.max_seconds / 60)} menit`} />
      {asg?.instructions && <Card><p className="text-sm">{asg.instructions}</p></Card>}
      {item && <Card><p className="text-sm">Baca dari hafalan (tanpa melihat). {item.quran_range ? `QS ${item.quran_range.surah}:${item.quran_range.from}–${item.quran_range.to}.` : ""} Pengajar menandai lancar bila hafalan dan bacaannya benar.</p></Card>}
      <Notice>Tips: cari tempat tenang, dekatkan ponsel ±20 cm, baca dengan tartil. Tidak ada yang mendengar selain pengajar & musyrif.</Notice>
      <SubmissionRecorder submissionId={s.id} objectPath={`${v.userId}/${s.id}`} maxSeconds={s.max_seconds} classId={classId} />
    </div>
  );
}
