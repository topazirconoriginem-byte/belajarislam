import Link from "next/link";
import { LessonList } from "@/components/learning";
import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, buttonClass, Card, Empty, PageHeader } from "@/components/ui";
import { ProgressPanel, type Progress } from "@/components/progress";
import { pickTab, Tabs } from "@/components/tabs";
import { fmtDateTime, label, levelLabel, nowMs } from "@/lib/format";
import { SessionTimeline, sessionPhases, type OutlineRow } from "@/components/session-timeline";
import { OutcomeList, type OutcomeStatus } from "@/components/outcomes";
import { competencyDescriptions } from "@/lib/settings";

const TABS = ["sesi", "materi", "setoran", "progres"] as const;

export default async function KelasSaya({ params, searchParams }: PageProps<"/belajar/kelas/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const v = await requireViewer();
  const sb = await createClient();
  const { data: c } = await sb.from("classes").select("id, title, format, status, capacity, min_quota, level_id, teacher_id, levels(number, title, track), teacher_profiles(display_name)").eq("id", id).maybeSingle();
  if (!c) notFound();
  const tz = v.profile.timezone;
  const [{ data: sessions }, { data: att }, { data: modules }, { data: lp }, { data: asg }, { data: subs }, { data: mates }, { data: ann }, { data: prog }, { data: outline }, { data: left }, { data: outcomes }] = await Promise.all([
    sb.from("sessions").select("id, start_at, status, topic, notes, assignment_note").eq("class_id", id).order("start_at"),
    sb.from("attendance").select("session_id, status, score, teacher_note").eq("user_id", v.userId),
    sb.from("modules").select("id, title, sort_order, lessons(id, title, kind, est_minutes, sort_order, is_required)").eq("level_id", c.level_id).eq("status", "published").order("sort_order"),
    sb.from("lesson_progress").select("lesson_id, completed_at").eq("user_id", v.userId),
    sb.from("assignments").select("id, title, instructions, due_at, is_exam").eq("class_id", id).order("due_at"),
    sb.from("recitation_submissions").select("id, assignment_id, status, attempt").eq("user_id", v.userId).eq("class_id", id).neq("status", "draft").order("attempt", { ascending: false }),
    sb.rpc("rpc_classmates", { p_class: id }),
    sb.from("announcements").select("id, title, body, created_at").eq("class_id", id).order("created_at", { ascending: false }).limit(5),
    sb.rpc("fn_class_progress", { p_class: id, p_learner: v.userId }),
    sb.rpc("rpc_class_session_outline", { p_class: id }),
    sb.rpc("class_seats_left", { p_class: id }),
    sb.rpc("rpc_outcome_status", { p_class: id, p_learner: v.userId }),
  ]);
  const rows = (outline ?? []) as OutlineRow[];
  const now = nowMs();
  const phases = sessionPhases(rows, now);
  const live = rows.filter((r) => r.status !== "cancelled");
  const current = live.find((r) => ["now", "next"].includes(phases.get(r.seq)!)) ?? null;
  const doneCount = live.filter((r) => phases.get(r.seq) === "done").length;
  const mateVisible = ["confirmed", "running", "completed"].includes(c.status) || c.format === "private";
  const filled = Math.max(0, c.capacity - Number(left ?? 0));
  const attBy = new Map((att ?? []).map((a) => [a.session_id, a.status]));
  const done = new Set((lp ?? []).filter((x) => x.completed_at).map((x) => x.lesson_id));
  const lvl = c.levels as unknown as { number: number; title: string; track: string };
  // Setoran nonaktif → hanya tugas ujian level yang tampil; tab setoran hilang bila tidak ada
  const recitationOn = !!(await sb.rpc("recitation_enabled_for", { p_class: id })).data;
  const tasks = (asg ?? []).filter((a) => recitationOn || a.is_exam);
  const todo = tasks.filter((a) => { const st = subs?.find((x) => x.assignment_id === a.id)?.status; return !st || st === "needs_redo"; }).length;
  const showSetoran = recitationOn || tasks.length > 0;
  const tabs = TABS.filter((t) => t !== "setoran" || showSetoran);
  // Tab bawaan: setoran bila ada tugas tertunda, selain itu sesi
  const tab = pickTab(sp.tab, tabs, todo ? "setoran" : "sesi");

  return (
    <div className="space-y-6">
      <PageHeader title={c.title} subtitle={<>{levelLabel(lvl)} · {(c.teacher_profiles as unknown as { display_name: string })?.display_name}{live.length > 0 && <> · {current ? `Sesi ${current.seq} dari ${live.length}` : `${doneCount}/${live.length} sesi selesai`}</>}</>}
        action={<Link href={`/pesan?pengajar=${c.teacher_id}`} className={buttonClass("secondary")}>Pesan ke pengajar</Link>} />

      {ann?.map((a) => <Card key={a.id} className="bg-brand-soft"><b>{a.title}</b><p className="text-sm">{a.body}</p></Card>)}

      <Tabs base={`/belajar/kelas/${id}`} active={tab} tabs={[
        { key: "sesi", label: `Sesi (${live.length})` }, { key: "materi", label: "Materi mandiri" },
        ...(showSetoran ? [{ key: "setoran", label: recitationOn ? "Setoran" : "Ujian", badge: todo }] : []), { key: "progres", label: "Progres" },
      ]} />

      {tab === "progres" && prog && <Card><ProgressPanel p={prog as Progress} descriptions={await competencyDescriptions(sb)} /></Card>}

      {tab === "progres" && !!outcomes?.length && (
        <Card className="space-y-3">
          <div><h2 className="font-semibold">Capaian tingkat ini</h2><p className="text-sm text-muted">Diuji langsung oleh pengajar. Semua bidang perlu lulus untuk menyelesaikan tingkat ini.</p></div>
          <OutcomeList items={outcomes as OutcomeStatus[]} />
        </Card>
      )}

      {tab === "materi" && <Card>
          <h2 className="mb-3 font-semibold">Materi mandiri</h2>
          {!modules?.length && <Empty>Materi segera tersedia.</Empty>}
          {(() => {
            // Status materi: selesai → ✓; materi pertama yang belum selesai = sedang dipelajari.
            let currentSet = false;
            return modules?.map((m) => (
              <div key={m.id} className="mb-5">
                <h3 className="mb-2 text-sm font-semibold text-muted">{m.title}</h3>
                <LessonList items={(m.lessons as { id: string; title: string; kind: string; est_minutes: number; sort_order: number }[])
                  .sort((a, b) => a.sort_order - b.sort_order).map((l) => {
                    const st = done.has(l.id) ? "done" as const : !currentSet ? ((currentSet = true), "current" as const) : "todo" as const;
                    return { key: l.id, href: `/belajar/lesson/${l.id}?kelas=${id}`, title: l.title, meta: `${l.kind} · ${l.est_minutes} mnt`, status: st };
                  })} />
              </div>
            ));
          })()}
        </Card>}
      {tab === "setoran" && <Card>
          <h2 className="mb-3 font-semibold">{recitationOn ? "Tugas rekam bacaan (setoran)" : "Ujian rekaman"}</h2>
          {!tasks.length && <Empty>Belum ada tugas.</Empty>}
          <ul className="space-y-3">
            {tasks.map((a) => {
              const s = subs?.find((x) => x.assignment_id === a.id);
              return (
                <li key={a.id} className="rounded-xl border border-line p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{a.title} {a.is_exam && <Badge tone="warn">Ujian</Badge>}</span>
                    {s ? <Badge tone={s.status === "accepted" ? "ok" : s.status === "needs_redo" ? "danger" : "neutral"}>{label(s.status)}</Badge> : <Badge>Belum setor</Badge>}
                  </div>
                  {a.instructions && <p className="mt-1 text-sm text-muted">{a.instructions}</p>}
                  {a.due_at && <p className="text-xs text-muted">Tenggat {fmtDateTime(a.due_at, tz)}</p>}
                  <div className="mt-2 flex gap-2">
                    {(!s || s.status === "needs_redo") && <Link href={`/belajar/setoran/baru?kelas=${id}&tugas=${a.id}`} className={buttonClass("primary")}>{s ? "Rekam ulang" : "Setor"}</Link>}
                    {s && <Link href={`/belajar/setoran/${s.id}`} className={buttonClass("secondary")}>Lihat</Link>}
                  </div>
                </li>
              );
            })}
          </ul>
          {recitationOn && <Link href={`/belajar/setoran/baru?kelas=${id}`} className="mt-3 inline-block text-sm text-brand underline">+ Rekaman tambahan di luar tugas (maks. 3/minggu)</Link>}
        </Card>}

      {tab === "sesi" && <>
      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Perjalanan {live.length} sesi</h2>
          <span className="text-xs text-muted">{doneCount} selesai · materi terbuka menjelang tiap sesi</span>
        </div>
        {!rows.length ? <Empty>Jadwal sesi akan tampil setelah kelas dibuka.</Empty> : (
          <SessionTimeline rows={rows} tz={tz} now={now} classId={id}
            attendance={attBy}
            grades={new Map((att ?? []).map((a) => [a.session_id, { score: a.score, teacher_note: a.teacher_note }]))}
            notes={new Map((sessions ?? []).map((s) => [s.id, s.notes]))} />
        )}
      </Card>

      {c.format === "group" && (
        <Card>
          <h2 className="font-semibold">Teman sekelas</h2>
          {/* §11.2: hanya nama depan; tampil setelah kelas dikonfirmasi */}
          {mateVisible
            ? <p className="mt-2 text-sm">{(mates as { first_name: string }[] | null)?.map((m) => m.first_name).join(", ") || "Belum ada teman sekelas."}</p>
            : <p className="mt-2 text-sm text-muted">Daftar teman sekelas tampil setelah kelas dikonfirmasi. Saat ini {filled} dari minimal {c.min_quota} peserta sudah mendaftar.</p>}
        </Card>
      )}
      </>}
    </div>
  );
}
