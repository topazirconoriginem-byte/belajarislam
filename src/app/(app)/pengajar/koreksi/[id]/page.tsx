import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, PageHeader } from "@/components/ui";
import { fmtDateTime, label } from "@/lib/format";
import { ReviewForm } from "./review-form";

export default async function KoreksiPage({ params }: PageProps<"/pengajar/koreksi/[id]">) {
  const { id } = await params;
  const v = await requireRole("teacher", "musyrif");
  const sb = await createClient();
  const { data: s } = await sb.from("recitation_submissions")
    .select("id, user_id, status, attempt, duration_sec, submitted_at, due_review_at, assignments(title, instructions, is_exam), classes(id, title, level_id), profiles:user_id(full_name)")
    .eq("id", id).maybeSingle();
  if (!s) notFound();
  const cls = s.classes as unknown as { id: string; title: string; level_id: string };
  const [{ data: comps }, { data: previous }] = await Promise.all([
    sb.from("level_competencies").select("required, min_score, competencies(id, name, description, descriptors, sort_order)").eq("level_id", cls.level_id),
    sb.from("recitation_submissions").select("id, attempt, status, submitted_at").eq("user_id", s.user_id).eq("class_id", cls.id).neq("id", id).neq("status", "draft").order("submitted_at", { ascending: false }).limit(3),
  ]);
  const asg = s.assignments as unknown as { title: string; instructions: string | null; is_exam: boolean } | null;
  const competencies = (comps ?? []).map((c) => ({ ...(c.competencies as unknown as { id: string; name: string; description: string | null; descriptors: Record<string, string>; sort_order: number }), required: c.required, min_score: c.min_score }))
    .sort((a, b) => a.sort_order - b.sort_order);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title={(s.profiles as unknown as { full_name: string }).full_name}
        subtitle={<>{asg?.title ?? "Setoran bebas"} · {cls.title} · percobaan ke-{s.attempt} · dikirim {s.submitted_at && fmtDateTime(s.submitted_at, v.profile.timezone)}</>}
        action={<div className="flex gap-1.5">{asg?.is_exam && <Badge tone="warn">Ujian level</Badge>}<Badge>{label(s.status)}</Badge></div>} />
      {asg?.instructions && <Card><p className="text-sm">{asg.instructions}</p></Card>}
      {!!previous?.length && (
        <Card><h2 className="text-sm font-semibold text-muted">Setoran sebelumnya</h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-3">{previous.map((p) => <li key={p.id} className="text-xs">#{p.attempt} · {label(p.status)}<audio controls preload="none" className="mt-1 w-full" src={`/api/media/setoran/${p.id}`} /></li>)}</ul>
        </Card>
      )}
      <ReviewForm submissionId={s.id} reviewerId={v.userId} audioSrc={`/api/media/setoran/${s.id}`} competencies={competencies} isExam={!!asg?.is_exam} disabled={s.status !== "submitted"} />
    </div>
  );
}
