import { FAMILY_ENABLED } from "@/lib/features";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, buttonClass, Card, Empty, PageHeader } from "@/components/ui";
import { ProgressPanel, type Progress } from "@/components/progress";
import { SessionTimeline, type OutlineRow } from "@/components/session-timeline";
import { ageFromYm, fmtDate, label, levelLabel, nowMs, segmentLabel } from "@/lib/format";
import { loadMemorization, MemoList, MemoSummary } from "@/components/memorization";
import { OutcomeList, type OutcomeStatus } from "@/components/outcomes";
import { MEMO_LABEL, type MemoStatus } from "@/lib/syllabus";

type Weekly = {
  sessions: { session_id: string; class_title: string; seq: number | null; start_at: string; plan_title: string | null; attendance: string | null; score: number | null; teacher_note: string | null; topics: string[] }[];
  memorization: { item: string; from: MemoStatus; to: MemoStatus; at: string }[];
};
import { competencyDescriptions } from "@/lib/settings";

/** Kelas & sesi seorang anak/remaja, dilihat orang tua (anak tidak login). Akses dijaga RLS is_guardian_of. */
export default async function AnakPage({ params }: PageProps<"/wali/anak/[id]">) {
  if (!FAMILY_ENABLED) redirect("/belajar");
  const { id } = await params;
  const v = await requireViewer();
  const sb = await createClient();
  const { data: link } = await sb.from("guardian_links")
    .select("minor_user_id, profiles:minor_user_id(full_name, account_type, birth_year_month)")
    .eq("guardian_user_id", v.userId).eq("minor_user_id", id).eq("status", "active").maybeSingle();
  if (!link) notFound();
  const kid = link.profiles as unknown as { full_name: string; account_type: string; birth_year_month: string | null };
  const tz = v.profile.timezone;

  const [{ data: members }, { data: att }] = await Promise.all([
    sb.from("class_members").select("class_id, classes(id, title, format, segment, levels(number, title, track), teacher_profiles(display_name))")
      .eq("user_id", id).in("status", ["active", "completed"]),
    sb.from("attendance").select("session_id, status, score, teacher_note").eq("user_id", id),
  ]);
  const attBy = new Map((att ?? []).map((a) => [a.session_id, a.status]));
  const grades = new Map((att ?? []).map((a) => [a.session_id, { score: a.score, teacher_note: a.teacher_note }]));
  const now = nowMs();
  const classes = await Promise.all((members ?? []).map(async (m) => {
    const [{ data: outline }, { data: prog }, { data: outcomes }] = await Promise.all([
      sb.rpc("rpc_class_session_outline", { p_class: m.class_id }),
      sb.rpc("fn_class_progress", { p_class: m.class_id, p_learner: id }),
      sb.rpc("rpc_outcome_status", { p_class: m.class_id, p_learner: id }),
    ]);
    return { m, outcomes: (outcomes ?? []) as OutcomeStatus[], rows: (outline ?? []) as OutlineRow[], prog: prog as Progress | null };
  }));
  const [descriptions, { data: weekly }, memo] = await Promise.all([
    competencyDescriptions(sb),
    sb.rpc("rpc_learner_weekly_report", { p_learner: id }),
    loadMemorization(sb, id),
  ]);
  const w = weekly as Weekly | null;

  return (
    <div className="space-y-6">
      <PageHeader title={kid.full_name}
        subtitle={<>{kid.account_type === "child" ? `Anak · ${ageFromYm(kid.birth_year_month) ?? "?"} tahun` : "Remaja"} · tombol &quot;Masuk sesi&quot; membuka kelas online untuk anak Anda (aktif 15 menit sebelum mulai).</>}
        action={<Link href="/wali" className={buttonClass("secondary")}>← Anak & Wali</Link>} />
      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">7 hari terakhir</h2>
        {w?.sessions.length ? (
          <ul className="space-y-2">
            {w.sessions.map((s) => (
              <li key={s.session_id} className="rounded-2xl bg-bg p-3 text-sm">
                <p className="font-semibold">{fmtDate(s.start_at, tz)} · {s.plan_title ?? s.class_title}{s.attendance && <span className="font-normal text-muted"> · {label(s.attendance)}</span>}{s.score != null && <Badge tone="ok">Nilai {s.score}/5</Badge>}</p>
                {s.topics.length > 0 && <p className="mt-1 text-muted">Materi: {s.topics.join(", ")}</p>}
                {s.teacher_note && <p className="mt-1">“{s.teacher_note}”</p>}
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">Belum ada sesi minggu ini.</p>}
        {w?.memorization.length ? (
          <p className="text-sm"><b>Hafalan naik:</b> {w.memorization.map((m) => `${m.item} (${MEMO_LABEL[m.to]})`).join(", ")}</p>
        ) : null}
      </Card>
      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">Hafalan</h2>
        <MemoSummary items={memo.items} progress={memo.progress} />
        <details><summary className="cursor-pointer text-sm font-semibold text-brand">Lihat semua hafalan & teks doa</summary>
          <div className="mt-3"><MemoList items={memo.items} progress={memo.progress} learnerId={id} canMark /></div>
        </details>
      </Card>
      {!classes.length && <Empty>Belum terdaftar di kelas. <Link href={`/program?segmen=${kid.account_type === "child" ? "child" : "minor"}&peserta=${id}`} className="text-brand underline">Pilih kelas</Link></Empty>}
      {classes.map(({ m, outcomes, rows, prog }) => {
        const c = m.classes as unknown as { id: string; title: string; format: string; segment: string; levels: { number: number; title: string; track: string }; teacher_profiles: { display_name: string } | null };
        return (
          <Card key={m.class_id} className="space-y-4">
            <div>
              <div className="flex flex-wrap gap-1.5"><Badge>{levelLabel(c.levels)}</Badge><Badge>{c.format === "group" ? "Kelompok" : "Privat"}</Badge><Badge>{segmentLabel(c.segment)}</Badge></div>
              <h2 className="mt-1 text-lg font-semibold">{c.title}</h2>
              <p className="text-sm text-muted">{c.teacher_profiles?.display_name}</p>
            </div>
            {rows.length
              ? <SessionTimeline rows={rows} tz={tz} now={now} classId={c.id} attendance={attBy} grades={grades} />
              : <Empty>Jadwal sesi tampil setelah kelas dibuka.</Empty>}
            {prog && <details className="rounded-2xl border border-line p-3"><summary className="cursor-pointer font-semibold">Progres</summary><div className="mt-3"><ProgressPanel p={prog} descriptions={descriptions} /></div></details>}
            {outcomes.length > 0 && <details className="rounded-2xl border border-line p-3"><summary className="cursor-pointer font-semibold">Capaian tingkat ini</summary><div className="mt-3"><OutcomeList items={outcomes} /></div></details>}
          </Card>
        );
      })}
    </div>
  );
}
