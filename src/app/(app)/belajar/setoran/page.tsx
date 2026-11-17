import Link from "next/link";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { fmtDateTime, label } from "@/lib/format";

/** FR-STR-09: riwayat setoran & "dengar kemajuanmu" — rekaman pertama vs terbaru. */
export default async function RiwayatSetoran() {
  const v = await requireViewer();
  const sb = await createClient();
  const { data: subs } = await sb.from("recitation_submissions")
    .select("id, status, submitted_at, audio_purged_at, assignments(title), classes(title)")
    .eq("user_id", v.userId).neq("status", "draft").order("submitted_at", { ascending: true });
  const withAudio = (subs ?? []).filter((s) => !s.audio_purged_at);
  const first = withAudio[0];
  const last = withAudio.length > 1 ? withAudio[withAudio.length - 1] : null;
  return (
    <div className="space-y-5">
      <PageHeader title="Riwayat setoran" />
      {first && last && (
        <Card>
          <h2 className="font-semibold">Dengar kemajuanmu</h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div><p className="text-sm text-muted">Pertama · {fmtDateTime(first.submitted_at!, v.profile.timezone)}</p><audio controls preload="none" className="mt-1 w-full" src={`/api/media/setoran/${first.id}`} /></div>
            <div><p className="text-sm text-muted">Terbaru · {fmtDateTime(last.submitted_at!, v.profile.timezone)}</p><audio controls preload="none" className="mt-1 w-full" src={`/api/media/setoran/${last.id}`} /></div>
          </div>
        </Card>
      )}
      {!subs?.length ? <Empty>Belum ada setoran.</Empty> : (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
          {[...subs].reverse().map((s) => (
            <li key={s.id}><Link href={`/belajar/setoran/${s.id}`} className="flex flex-wrap items-center justify-between gap-2 p-3 hover:bg-brand-soft">
              <span><b>{(s.assignments as unknown as { title: string } | null)?.title ?? "Setoran bebas"}</b> <span className="text-sm text-muted">· {(s.classes as unknown as { title: string })?.title}</span></span>
              <Badge tone={s.status === "accepted" ? "ok" : s.status === "needs_redo" ? "danger" : "neutral"}>{label(s.status)}</Badge>
            </Link></li>
          ))}
        </ul>
      )}
    </div>
  );
}
