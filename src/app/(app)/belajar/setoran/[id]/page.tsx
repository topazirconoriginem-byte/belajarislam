import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, PageHeader } from "@/components/ui";
import { fmtDateTime, label } from "@/lib/format";
import { AnnotatedPlayer } from "@/components/annotated-player";
import { togglePortfolio } from "../../actions";

/** Hasil koreksi: skor rubrik, komentar bertanda waktu pada waveform, balasan audio (FR-STR-07). */
export default async function SetoranDetail({ params }: PageProps<"/belajar/setoran/[id]">) {
  const { id } = await params;
  const v = await requireViewer();
  const sb = await createClient();
  const { data: s } = await sb.from("recitation_submissions").select("id, user_id, status, attempt, submitted_at, duration_sec, audio_purged_at, keep_as_portfolio, assignments(title)").eq("id", id).maybeSingle();
  if (!s) notFound();
  const { data: review } = await sb.from("recitation_reviews").select("id, outcome, summary, reviewed_at, review_annotations(id, timestamp_ms, comment, audio_path)").eq("submission_id", id).maybeSingle();
  const { data: scores } = await sb.from("rubric_scores").select("score, competencies(name, sort_order)").eq("subject_id", id).eq("is_calibration", false);
  const anns = ((review?.review_annotations ?? []) as { id: string; timestamp_ms: number; comment: string | null; audio_path: string | null }[]).sort((a, b) => a.timestamp_ms - b.timestamp_ms);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={(s.assignments as unknown as { title: string } | null)?.title ?? "Setoran bebas"}
        subtitle={<>Percobaan ke-{s.attempt} · {s.submitted_at && fmtDateTime(s.submitted_at, v.profile.timezone)}</>}
        action={<Badge tone={s.status === "accepted" ? "ok" : s.status === "needs_redo" ? "danger" : "neutral"}>{label(s.status)}</Badge>} />
      {s.audio_purged_at ? <Card><p className="text-sm text-muted">Rekaman telah dihapus sesuai kebijakan retensi. Skor & catatan tetap tersimpan.</p></Card> : (
        <AnnotatedPlayer src={`/api/media/setoran/${s.id}`} annotations={anns.map((a) => ({ ...a, audioSrc: a.audio_path ? `/api/media/anotasi/${a.id}` : null }))} />
      )}
      {review && (
        <Card>
          <h2 className="font-semibold">Catatan pengajar</h2>
          <p className="mt-1 text-sm">{review.summary}</p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {(scores ?? []).sort((a, b) => (a.competencies as unknown as { sort_order: number }).sort_order - (b.competencies as unknown as { sort_order: number }).sort_order).map((x, i) => (
              <li key={i} className="flex justify-between rounded-lg bg-brand-soft px-3 py-2 text-sm"><span>{(x.competencies as unknown as { name: string }).name}</span><b>{x.score}/4</b></li>
            ))}
          </ul>
        </Card>
      )}
      {s.user_id === v.userId && !s.audio_purged_at && v.profile.account_type !== "minor" && (
        <form action={togglePortfolio} className="text-sm">
          <input type="hidden" name="id" value={s.id} /><input type="hidden" name="keep" value={s.keep_as_portfolio ? "0" : "1"} />
          <button className="text-brand underline">{s.keep_as_portfolio ? "Jangan simpan sebagai portofolio" : "Simpan rekaman ini sebagai portofolio (dikecualikan dari penghapusan otomatis)"}</button>
        </form>
      )}
    </div>
  );
}
