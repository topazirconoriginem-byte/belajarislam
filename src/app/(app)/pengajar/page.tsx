import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { PRIVATE_CREDITS_ENABLED } from "@/lib/features";
import { settingBool } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { Badge, buttonClass, Card, Empty, Notice, PageHeader } from "@/components/ui";
import { DashboardGrid, PrimaryAction, RailCard, type Primary } from "@/components/primary-action";
import { fmtDateTime, nowMs } from "@/lib/format";
import { getTrialOffer } from "@/lib/trial";

/** FR-TCH-01: dashboard hari ini — sesi, setoran menunggu, booking baru, ujian & tes penempatan untuk dinilai. */
export default async function PengajarDashboard({ searchParams }: PageProps<"/pengajar">) {
  const v = await requireRole("teacher");
  const sp = await searchParams;
  const sb = await createClient();
  const tz = v.profile.timezone;
  const recitationOn = await settingBool(sb, "feature.recitation", false);
  const now = new Date();
  const dayEnd = new Date(now.getTime() + 36 * 3600e3);
  const [{ data: sessions }, { data: queue }, { data: bookings }, { data: placements }, { data: classes }, { data: trialRows }, { data: room }, offer] = await Promise.all([
    sb.from("sessions").select("id, start_at, end_at, status, classes(title, format)").eq("teacher_id", v.userId).eq("status", "scheduled")
      .gte("end_at", new Date(now.getTime() - 6 * 3600e3).toISOString()).lte("start_at", dayEnd.toISOString()).order("start_at"),
    sb.from("recitation_submissions").select("id, submitted_at, due_review_at, attempt, assignments(title, is_exam), classes!inner(title, teacher_id), profiles:user_id(full_name)")
      .eq("status", "submitted").order("due_review_at"),
    sb.from("bookings").select("id, created_at, sessions(start_at), learner:learner_id(full_name)").eq("teacher_id", v.userId).eq("status", "booked")
      .gte("created_at", new Date(now.getTime() - 3 * 864e5).toISOString()).order("created_at", { ascending: false }),
    sb.from("placement_tests").select("id, submitted_at, due_at, profiles:user_id(full_name)").eq("status", "submitted").order("due_at").limit(10),
    sb.from("classes").select("id, title, format, status").eq("teacher_id", v.userId).eq("purpose", "regular").in("status", ["open", "confirmed", "running"]).order("created_at"),
    sb.from("trials").select("id, profiles:user_id(full_name), sessions!inner(id, start_at, end_at)").eq("teacher_id", v.userId).eq("status", "scheduled"),
    sb.from("teacher_meeting_rooms").select("teacher_id").eq("teacher_id", v.userId).maybeSingle(),
    getTrialOffer(sb),
  ]);
  const overdue = (queue ?? []).filter((q) => q.due_review_at && new Date(q.due_review_at) < now).length;
  const name = (x: unknown) => (x as { full_name: string }).full_name;
  const title = (x: unknown) => (x as { title: string }).title;

  const trials = ((trialRows ?? []) as unknown as { id: string; profiles: { full_name: string } | null; sessions: { id: string; start_at: string; end_at: string } }[])
    .sort((a, b) => a.sessions.start_at.localeCompare(b.sessions.start_at));
  const toReport = trials.filter((t) => new Date(t.sessions.end_at).getTime() < nowMs());

  // Aksi utama pengajar: sesi ≤15 menit → koreksi lewat SLA → tes penempatan → antrian koreksi → sesi berikutnya
  const next = sessions?.[0];
  const soon = next && new Date(next.start_at).getTime() - nowMs() < 15 * 60_000;
  const q0 = queue?.[0];
  const primary: Primary =
    soon && next ? { kind: "live", title: "Sesi dimulai sebentar lagi", body: `${title(next.classes)} · ${fmtDateTime(next.start_at, tz)}`, href: `/api/sesi/${next.id}/masuk`, external: true, cta: "Mulai sesi", secondary: { href: `/pengajar/sesi/${next.id}`, label: "Kelola sesi" } }
    : toReport[0] ? { kind: "review", title: `Tulis saran kelas untuk ${toReport[0].profiles?.full_name ?? "peserta trial"}`, body: `Trial ${fmtDateTime(toReport[0].sessions.start_at, tz)}${toReport.length > 1 ? ` · +${toReport.length - 1} lainnya` : ""}. Peserta menunggu saranmu untuk memilih kelas.`, href: `/pengajar/sesi/${toReport[0].sessions.id}`, cta: "Isi hasil trial" }
    : overdue && q0 ? { kind: "redo", title: `${overdue} koreksi melewati batas 48 jam`, body: `Dahulukan ${name(q0.profiles)} · ${title(q0.classes)}.`, href: `/pengajar/koreksi/${q0.id}`, cta: "Koreksi sekarang" }
    : placements?.[0] ? { kind: "review", title: `Nilai tes penempatan ${name(placements[0].profiles)}`, body: `Tenggat ${placements[0].due_at ? fmtDateTime(placements[0].due_at, tz) : "-"}${placements.length > 1 ? ` · +${placements.length - 1} lainnya` : ""}.`, href: `/pengajar/penempatan/${placements[0].id}`, cta: "Mulai menilai" }
    : q0 ? { kind: "review", title: `Koreksi setoran ${name(q0.profiles)}`, body: `${(q0.assignments as unknown as { title: string } | null)?.title ?? "Setoran bebas"} · ${(queue?.length ?? 0) > 1 ? `${queue!.length - 1} lainnya menunggu` : "satu-satunya di antrian"}.`, href: `/pengajar/koreksi/${q0.id}`, cta: "Koreksi" }
    : offer && !room ? { kind: "setup", title: "Pasang link Zoom tetapmu", body: "Peserta baru bisa memilihmu untuk trial setelah link Zoom dan jam ketersediaan terisi.", href: "/pengajar/ketersediaan", cta: "Isi link Zoom" }
    : next ? { kind: "next", title: "Sesi berikutnya", body: `${title(next.classes)} · ${fmtDateTime(next.start_at, tz)}. Siapkan materi & presensi.`, href: `/pengajar/sesi/${next.id}`, cta: "Siapkan sesi" }
    : { kind: "idle", title: "Tidak ada yang mendesak. Alhamdulillah!", body: PRIVATE_CREDITS_ENABLED ? "Perbarui slot ketersediaan agar peserta privat bisa booking." : "Perbarui slot ketersediaan agar admin mudah menjadwalkan kelas.", href: "/pengajar/ketersediaan", cta: "Atur ketersediaan" };

  return (
    <div className="space-y-5">
      <PageHeader title="Dashboard Pengajar" subtitle={fmtDateTime(now, tz, { hour: undefined, minute: undefined, timeZoneName: undefined })}
        action={<div className="flex gap-2"><Link href="/pengajar/ketersediaan" className={buttonClass("secondary")}>Ketersediaan</Link><Link href="/pengajar/honor" className={buttonClass("secondary")}>Honor</Link></div>} />
      {sp.ok === "placement" && <Notice tone="ok">Hasil tes penempatan terkirim ke peserta.</Notice>}
      <PrimaryAction action={primary} />
      <DashboardGrid
        main={
          <div className={recitationOn || queue?.length ? "grid gap-5 xl:grid-cols-2" : ""}>
            <Card>
              <h2 className="mb-3 flex items-center justify-between font-bold">Sesi 36 jam ke depan <Badge>{sessions?.length ?? 0}</Badge></h2>
              {!sessions?.length ? <Empty>Tidak ada sesi dalam 36 jam.</Empty> : (
                <ul className="divide-y divide-line">{sessions.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <span className="min-w-0"><b className="block">{fmtDateTime(s.start_at, tz)}</b><span className="text-muted">{title(s.classes)}</span></span>
                    <span className="flex gap-2"><a href={`/api/sesi/${s.id}/masuk`} className={buttonClass("primary", "min-h-9 px-3.5 text-sm")}>Mulai</a><Link href={`/pengajar/sesi/${s.id}`} className={buttonClass("secondary", "min-h-9 px-3.5 text-sm")}>Kelola</Link></span>
                  </li>
                ))}</ul>
              )}
            </Card>
            {(recitationOn || !!queue?.length) && <Card>
              <h2 className="mb-3 flex items-center justify-between font-bold">Antrian koreksi {overdue > 0 ? <Badge tone="danger">{overdue} lewat SLA</Badge> : <Badge>{queue?.length ?? 0}</Badge>}</h2>
              {!queue?.length ? <Empty>Tidak ada setoran menunggu.</Empty> : (
                <ul className="divide-y divide-line">{queue.map((q) => {
                  const late = q.due_review_at && new Date(q.due_review_at) < now;
                  return (
                    <li key={q.id}><Link href={`/pengajar/koreksi/${q.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm hover:text-brand">
                      <span className="min-w-0"><b className="block">{name(q.profiles)}</b><span className="text-muted">{(q.assignments as unknown as { title: string } | null)?.title ?? "Setoran bebas"} · {title(q.classes)}</span>
                        {(q.assignments as unknown as { is_exam: boolean } | null)?.is_exam && <> <Badge tone="warn">Ujian</Badge></>}</span>
                      <Badge tone={late ? "danger" : "neutral"}>{q.due_review_at ? fmtDateTime(q.due_review_at, tz) : "-"}</Badge>
                    </Link></li>
                  );
                })}</ul>
              )}
            </Card>}
          </div>
        }
        rail={<>
          <RailCard title="Trial terjadwal" action={<Badge tone={toReport.length ? "warn" : "neutral"}>{trials.length}</Badge>}>
            {!trials.length ? <p className="text-sm text-muted">Belum ada trial.</p> : <ul className="text-sm">{trials.map((t) => (
              <li key={t.id}><Link href={`/pengajar/sesi/${t.sessions.id}`} className="inline-block py-2 font-semibold text-brand hover:underline">{t.profiles?.full_name ?? "Peserta"}</Link> <span className="text-muted">· {fmtDateTime(t.sessions.start_at, tz)}</span></li>
            ))}</ul>}
          </RailCard>
          {!!placements?.length && <RailCard title="Tes penempatan" action={<Badge tone={placements?.length ? "warn" : "neutral"}>{placements?.length ?? 0}</Badge>}>
            {!placements?.length ? <p className="text-sm text-muted">Tidak ada yang menunggu.</p> : <ul className="text-sm">{placements.map((p) => (
              <li key={p.id}><Link href={`/pengajar/penempatan/${p.id}`} className="inline-block py-2 font-semibold text-brand hover:underline">{name(p.profiles)}</Link> <span className="text-muted">· {p.due_at && fmtDateTime(p.due_at, tz)}</span></li>
            ))}</ul>}
          </RailCard>}
          {PRIVATE_CREDITS_ENABLED && <RailCard title="Booking privat baru">
            {!bookings?.length ? <p className="text-sm text-muted">Belum ada booking dalam 3 hari.</p> : <ul className="space-y-1.5 text-sm">{bookings.map((b) => <li key={b.id}><b>{name(b.learner)}</b> <span className="text-muted">· {fmtDateTime((b.sessions as unknown as { start_at: string }).start_at, tz)}</span></li>)}</ul>}
          </RailCard>}
          <RailCard title="Kelas saya">
            {!classes?.length ? <p className="text-sm text-muted">Belum ada kelas aktif.</p> : <ul className="text-sm">{classes.map((c) => <li key={c.id}><Link href={`/pengajar/kelas/${c.id}`} className="inline-block py-2 font-semibold text-brand hover:underline">{c.title}</Link> <span className="text-muted">({c.format === "group" ? "kelompok" : "privat"})</span></li>)}</ul>}
          </RailCard>
        </>}
      />
    </div>
  );
}
