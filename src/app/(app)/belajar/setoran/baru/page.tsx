import Link from "next/link";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, Notice, PageHeader } from "@/components/ui";
import { createSubmission } from "../../actions";
import { SubmissionRecorder } from "./submission-recorder";

export default async function SetoranBaru({ searchParams }: PageProps<"/belajar/setoran/baru">) {
  const v = await requireViewer();
  const sp = await searchParams;
  const classId = String(sp.kelas ?? "");
  const asgId = typeof sp.tugas === "string" ? sp.tugas : null;
  const sb = await createClient();
  const { data: asg } = asgId ? await sb.from("assignments").select("title, instructions, quran_range").eq("id", asgId).maybeSingle() : { data: null };

  // Buat/gunakan draf di server (cek akun aktif, keanggotaan, batas setoran bebas)
  const r = await createSubmission(classId, asgId);
  if ("error" in r) {
    return (<div className="mx-auto max-w-xl space-y-4"><Notice tone="danger">{r.error}</Notice><Link href="/belajar" className="text-brand underline">Kembali</Link></div>);
  }
  const s = r.submission;
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageHeader title={asg?.title ?? "Setoran bebas"} subtitle={`Percobaan ke-${s.attempt} · maksimal ${Math.round(s.max_seconds / 60)} menit`} />
      {asg?.instructions && <Card><p className="text-sm">{asg.instructions}</p></Card>}
      <Notice>Tips: cari tempat tenang, dekatkan ponsel ±20 cm, baca dengan tartil. Tidak ada yang mendengar selain pengajar & musyrif.</Notice>
      <SubmissionRecorder submissionId={s.id} objectPath={`${v.userId}/${s.id}`} maxSeconds={s.max_seconds} classId={classId} />
    </div>
  );
}
