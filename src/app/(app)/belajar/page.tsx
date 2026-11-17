import Link from "next/link";
import { requireViewer, hasRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, buttonClass, Card, Empty, Notice, PageHeader } from "@/components/ui";
import { ProgressPanel, type Progress } from "@/components/progress";
import { fmtDateTime, label } from "@/lib/format";
import { redirect } from "next/navigation";

/** FR-LRN-01 / FR-PRG-02: level saya, apa berikutnya, kapan sesi berikutnya, kompetensi yang perlu diperbaiki. */
export default async function BelajarPage({ searchParams }: PageProps<"/belajar">) {
  const v = await requireViewer();
  if (hasRole(v, "guardian") && !hasRole(v, "learner")) redirect("/wali");
  const sp = await searchParams;
  const sb = await createClient();
  const tz = v.profile.timezone;

  const { data: memberships } = await sb
    .from("class_members")
    .select("class_id, status, classes(id, title, format, teacher_id, level_id, levels(number, title), teacher_profiles(display_name))")
    .eq("user_id", v.userId).in("status", ["active", "completed"]);
  const classIds = (memberships ?? []).map((m) => m.class_id);

  const [{ data: sessions }, { data: assignments }, { data: subs }, { data: placement }, { data: certs }, { data: exams }] = await Promise.all([
    sb.from("sessions").select("id, class_id, start_at, end_at, status").in("class_id", classIds.length ? classIds : ["00000000-0000-0000-0000-000000000000"])
      .eq("status", "scheduled").gte("end_at", new Date().toISOString()).order("start_at").limit(5),
    sb.from("assignments").select("id, class_id, title, due_at, is_exam").in("class_id", classIds.length ? classIds : ["00000000-0000-0000-0000-000000000000"]).order("due_at"),
    sb.from("recitation_submissions").select("id, assignment_id, status, created_at").eq("user_id", v.userId).neq("status", "draft"),
    sb.from("placement_tests").select("id, status, placement_results(recommended_level_id, levels:recommended_level_id(number, title))").eq("user_id", v.userId).order("created_at", { ascending: false }).limit(1),
    sb.from("certificates").select("number, level_title, issued_at").eq("learner_id", v.userId).is("revoked_at", null),
    sb.from("level_exams").select("id, status, remedial_plan, retake_at").eq("learner_id", v.userId).eq("status", "rejected"),
  ]);

  const subByAsg = new Map<string, string>();
  for (const s of subs ?? []) if (s.assignment_id && !["needs_redo"].includes(subByAsg.get(s.assignment_id) ?? "")) subByAsg.set(s.assignment_id, s.status);
  const pending = (assignments ?? []).filter((a) => !subByAsg.has(a.id) || subByAsg.get(a.id) === "needs_redo");
  const progresses = await Promise.all((memberships ?? []).filter((m) => m.status === "active").map(async (m) => {
    const { data } = await sb.rpc("fn_class_progress", { p_class: m.class_id, p_learner: v.userId });
    return { m, p: data as Progress };
  }));
  const next = sessions?.[0];
  const pl = placement?.[0];
  const firstName = v.profile.full_name.split(" ")[0];

  return (
    <div className="space-y-6">
      <PageHeader title={`Assalamu'alaikum, ${firstName}`} subtitle="Lanjutkan belajar — sedikit demi sedikit, tapi rutin." />
      {typeof sp.err === "string" && <Notice tone="danger">{sp.err === "forbidden" ? "Anda tidak berwenang membuka halaman tersebut." : sp.err}</Notice>}
      {sp.ok === "waitlist" && <Notice tone="ok">Kamu masuk daftar tunggu. Kami kabari bila kursi tersedia.</Notice>}

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <h2 className="text-sm font-semibold text-muted">Sesi berikutnya</h2>
          {next ? (
            <>
              <p className="mt-1 text-lg font-bold">{fmtDateTime(next.start_at, tz)}</p>
              <p className="text-sm text-muted">{(memberships?.find((m) => m.class_id === next.class_id)?.classes as unknown as { title: string })?.title}</p>
              {/* FR-LIVE-03: link tidak pernah dirender; tombol membuka rute yang memeriksa akses & mencatat audit */}
              <a href={`/api/sesi/${next.id}/masuk`} className={buttonClass("primary", "mt-3 w-full")}>Masuk Kelas</a>
              <p className="mt-1 text-xs text-muted">Aktif 15 menit sebelum sesi.</p>
            </>
          ) : <p className="mt-2 text-sm text-muted">Belum ada sesi terjadwal.</p>}
        </Card>
        <Card>
          <h2 className="text-sm font-semibold text-muted">Setoran menunggu</h2>
          {pending.length ? (
            <ul className="mt-2 space-y-2">
              {pending.slice(0, 3).map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2 text-sm">
                  <span>{a.title}{subByAsg.get(a.id) === "needs_redo" && <> <Badge tone="warn">Perlu Ulang</Badge></>}</span>
                  <Link href={`/belajar/setoran/baru?kelas=${a.class_id}&tugas=${a.id}`} className="font-semibold text-brand">Setor</Link>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-muted">Tidak ada tugas setoran. Alhamdulillah!</p>}
        </Card>
        <Card>
          <h2 className="text-sm font-semibold text-muted">Tes penempatan</h2>
          {!pl ? (
            <><p className="mt-2 text-sm">Belum mengikuti tes.</p><Link href="/belajar/tes-penempatan" className={buttonClass("primary", "mt-3 w-full")}>Mulai tes</Link></>
          ) : pl.status === "scored" ? (
            <p className="mt-2 text-sm">Rekomendasi: <b>Level {(pl.placement_results as unknown as { levels: { number: number; title: string } }[])[0]?.levels?.number} — {(pl.placement_results as unknown as { levels: { number: number; title: string } }[])[0]?.levels?.title}</b>. <Link href="/program" className="text-brand underline">Pilih kelas</Link></p>
          ) : <p className="mt-2 text-sm">{label(pl.status)} — hasil dalam 48 jam. <Link className="text-brand underline" href="/belajar/tes-penempatan">Lihat</Link></p>}
        </Card>
      </div>

      {exams?.map((e) => (
        <Notice key={e.id} tone="warn"><b>Rencana perbaikan:</b> {e.remedial_plan}{e.retake_at && <> · Ujian ulang {fmtDateTime(e.retake_at, tz)}</>}</Notice>
      ))}

      <section className="space-y-4">
        <h2 className="text-lg font-bold">Kelas saya</h2>
        {!progresses.length && <Empty>Belum terdaftar di kelas. <Link href="/program" className="text-brand underline">Lihat program</Link> atau <Link href="/belajar/privat" className="text-brand underline">booking privat</Link>.</Empty>}
        {progresses.map(({ m, p }) => {
          const c = m.classes as unknown as { id: string; title: string; format: string; levels: { number: number; title: string }; teacher_profiles: { display_name: string } };
          return (
            <Card key={m.class_id}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex gap-1.5"><Badge>Level {c.levels.number}</Badge><Badge>{c.format === "group" ? "Kelompok" : "Privat"}</Badge></div>
                  <h3 className="mt-1 text-lg font-semibold">{c.title}</h3>
                  <p className="text-sm text-muted">{c.teacher_profiles?.display_name}</p>
                </div>
                <Link href={`/belajar/kelas/${c.id}`} className={buttonClass("secondary")}>Buka kelas</Link>
              </div>
              {p && <ProgressPanel p={p} />}
            </Card>
          );
        })}
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Syahadah</h2>
          {certs?.length ? <ul className="mt-2 space-y-1 text-sm">{certs.map((c) => <li key={c.number}><Link className="text-brand underline" href={`/sertifikat/${encodeURIComponent(c.number)}`}>{c.level_title}</Link></li>)}</ul>
            : <p className="mt-2 text-sm text-muted">Syahadah terbit setelah lulus ujian level.</p>}
        </Card>
        <Card>
          <h2 className="font-semibold">Riwayat setoran</h2>
          <p className="mt-2 text-sm text-muted">Dengar kemajuanmu — bandingkan rekaman pertama dan terbaru.</p>
          <Link href="/belajar/setoran" className={buttonClass("secondary", "mt-3")}>Buka riwayat</Link>
        </Card>
      </section>
    </div>
  );
}
