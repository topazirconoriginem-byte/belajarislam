import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, buttonClass, Card, Empty, Notice, PageHeader } from "@/components/ui";
import { pickTab, Tabs } from "@/components/tabs";
import { fmtDateTime } from "@/lib/format";

/** FR-TCH-01: dashboard hari ini — sesi, setoran menunggu, booking baru, ujian & tes penempatan untuk dinilai. */
export default async function PengajarDashboard({ searchParams }: PageProps<"/pengajar">) {
  const v = await requireRole("teacher");
  const sp = await searchParams;
  const sb = await createClient();
  const tz = v.profile.timezone;
  const now = new Date();
  const dayEnd = new Date(now.getTime() + 36 * 3600e3);
  const [{ data: sessions }, { data: queue }, { data: bookings }, { data: placements }, { data: classes }] = await Promise.all([
    sb.from("sessions").select("id, start_at, end_at, status, classes(title, format)").eq("teacher_id", v.userId).eq("status", "scheduled")
      .gte("end_at", new Date(now.getTime() - 6 * 3600e3).toISOString()).lte("start_at", dayEnd.toISOString()).order("start_at"),
    sb.from("recitation_submissions").select("id, submitted_at, due_review_at, attempt, assignments(title, is_exam), classes!inner(title, teacher_id), profiles:user_id(full_name)")
      .eq("status", "submitted").order("due_review_at"),
    sb.from("bookings").select("id, created_at, sessions(start_at), learner:learner_id(full_name)").eq("teacher_id", v.userId).eq("status", "booked")
      .gte("created_at", new Date(now.getTime() - 3 * 864e5).toISOString()).order("created_at", { ascending: false }),
    sb.from("placement_tests").select("id, submitted_at, due_at, profiles:user_id(full_name)").eq("status", "submitted").order("due_at").limit(10),
    sb.from("classes").select("id, title, format, status").eq("teacher_id", v.userId).in("status", ["open", "confirmed", "running"]).order("created_at"),
  ]);
  const tab = pickTab(sp.tab, ["hari-ini", "lainnya"] as const, "hari-ini");
  const overdue = (queue ?? []).filter((q) => q.due_review_at && new Date(q.due_review_at) < now).length;

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard Pengajar" subtitle={fmtDateTime(now, tz, { hour: undefined, minute: undefined, timeZoneName: undefined })}
        action={<div className="flex gap-2"><Link href="/pengajar/ketersediaan" className={buttonClass("secondary")}>Ketersediaan</Link><Link href="/pengajar/honor" className={buttonClass("secondary")}>Honor</Link></div>} />
      {sp.ok === "placement" && <Notice tone="ok">Hasil tes penempatan terkirim ke peserta.</Notice>}
      <Tabs base="/pengajar" active={tab} tabs={[
        { key: "hari-ini", label: "Hari ini", badge: (sessions?.length ?? 0) + (queue?.length ?? 0) },
        { key: "lainnya", label: "Kelas, tes & booking", badge: (placements?.length ?? 0) + (bookings?.length ?? 0) },
      ]} />
      {overdue > 0 && <Notice tone="danger">{overdue} rekaman melewati batas koreksi 48 jam — dahulukan yang paling atas.</Notice>}
      {tab === "hari-ini" && <>
      <Card>
        <h2 className="mb-3 font-semibold">Sesi (36 jam ke depan)</h2>
        {!sessions?.length ? <Empty>Tidak ada sesi dalam 36 jam.</Empty> : (
          <ul className="divide-y divide-line">{sessions.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span><b>{fmtDateTime(s.start_at, tz)}</b> · {(s.classes as unknown as { title: string }).title}</span>
              <span className="flex gap-2"><a href={`/api/sesi/${s.id}/masuk`} className={buttonClass("primary")}>Mulai sesi</a><Link href={`/pengajar/sesi/${s.id}`} className={buttonClass("secondary")}>Kelola sesi</Link></span>
            </li>
          ))}</ul>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 font-semibold">Antrian koreksi rekaman</h2>
        {!queue?.length ? <Empty>Tidak ada setoran menunggu.</Empty> : (
          <ul className="divide-y divide-line">{queue.map((q) => {
            const late = q.due_review_at && new Date(q.due_review_at) < now;
            return (
              <li key={q.id}><Link href={`/pengajar/koreksi/${q.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm hover:text-brand">
                <span><b>{(q.profiles as unknown as { full_name: string }).full_name}</b> · {(q.assignments as unknown as { title: string } | null)?.title ?? "Setoran bebas"} · {(q.classes as unknown as { title: string }).title}
                  {(q.assignments as unknown as { is_exam: boolean } | null)?.is_exam && <> <Badge tone="warn">Ujian</Badge></>}</span>
                <Badge tone={late ? "danger" : "neutral"}>Tenggat {q.due_review_at ? fmtDateTime(q.due_review_at, tz) : "-"}</Badge>
              </Link></li>
            );
          })}</ul>
        )}
      </Card>

      </>}

      {tab === "lainnya" && <>
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="mb-3 font-semibold">Kelas saya</h2>
          <ul className="space-y-1 text-sm">{classes?.map((c) => <li key={c.id}><Link href={`/pengajar/kelas/${c.id}`} className="text-brand underline">{c.title}</Link> <span className="text-muted">({c.format === "group" ? "kelompok" : "privat"})</span></li>)}</ul>
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold">Tes penempatan (SLA 48 jam)</h2>
          {!placements?.length ? <Empty>Tidak ada.</Empty> : <ul className="space-y-1 text-sm">{placements.map((p) => (
            <li key={p.id}><Link href={`/pengajar/penempatan/${p.id}`} className="text-brand underline">{(p.profiles as unknown as { full_name: string }).full_name}</Link> <span className="text-muted">· tenggat {p.due_at && fmtDateTime(p.due_at, tz)}</span></li>
          ))}</ul>}
        </Card>
      </div>

      {!!bookings?.length && (
        <Card>
          <h2 className="mb-3 font-semibold">Booking privat baru</h2>
          <ul className="text-sm">{bookings.map((b) => <li key={b.id}>{(b.learner as unknown as { full_name: string }).full_name} · {fmtDateTime((b.sessions as unknown as { start_at: string }).start_at, tz)}</li>)}</ul>
        </Card>
      )}
      </>}
    </div>
  );
}
