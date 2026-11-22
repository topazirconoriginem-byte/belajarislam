import Link from "next/link";
import { requireViewer, hasRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, buttonClass, Card, Empty, Meter, Notice, PageHeader } from "@/components/ui";
import { masteryLabel, type Progress } from "@/components/progress";
import { PrimaryAction, type Primary } from "@/components/primary-action";
import { fmtDateTime, levelLabel, nowMs } from "@/lib/format";
import { settingBool } from "@/lib/settings";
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
    .select("class_id, status, classes(id, title, format, teacher_id, level_id, levels(number, title, track), teacher_profiles(display_name))")
    .eq("user_id", v.userId).in("status", ["active", "completed"]);
  const classIds = (memberships ?? []).map((m) => m.class_id);

  const [recitationOn, placementOn] = await Promise.all([settingBool(sb, "feature.recitation", false), settingBool(sb, "feature.placement_test", false)]);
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
  // Setoran nonaktif: hanya ujian level yang tetap muncul sebagai tugas rekaman
  const pending = (assignments ?? []).filter((a) => (recitationOn || a.is_exam) && (!subByAsg.has(a.id) || subByAsg.get(a.id) === "needs_redo"));
  const progresses = await Promise.all((memberships ?? []).filter((m) => m.status === "active").map(async (m) => {
    const { data } = await sb.rpc("fn_class_progress", { p_class: m.class_id, p_learner: v.userId });
    return { m, p: data as Progress };
  }));
  const next = sessions?.[0];
  const pl = placement?.[0];
  const firstName = v.profile.full_name.split(" ")[0];
  const classTitle = (id: string) => (memberships?.find((m) => m.class_id === id)?.classes as unknown as { title: string })?.title ?? "";
  const redo = pending.find((a) => subByAsg.get(a.id) === "needs_redo");
  const plLevel = (pl?.placement_results as unknown as { levels: { number: number; title: string } }[] | undefined)?.[0]?.levels;
  // Satu aksi prioritas: sesi segera → setoran perlu ulang → setoran tertunda → tes penempatan → sesi berikutnya
  const soon = next && new Date(next.start_at).getTime() - nowMs() < 15 * 60_000;
  const primary: Primary =
    soon && next ? { kind: "live", title: "Sesi dimulai sebentar lagi", body: `${classTitle(next.class_id)} · ${fmtDateTime(next.start_at, tz)}`, href: `/api/sesi/${next.id}/masuk`, cta: "Masuk kelas sekarang", external: true }
    : redo ? { kind: "redo", title: "Ada rekaman yang perlu diulang", body: `${redo.title} — dengarkan catatan pengajar, lalu rekam ulang.`, href: `/belajar/setoran/baru?kelas=${redo.class_id}&tugas=${redo.id}`, cta: "Rekam ulang" }
    : pending[0] ? { kind: "submit", title: "Rekam bacaanmu (setoran)", body: `${pending[0].title}${pending[0].due_at ? ` · tenggat ${fmtDateTime(pending[0].due_at, tz)}` : ""}${pending.length > 1 ? ` · +${pending.length - 1} tugas lain` : ""}`, href: `/belajar/setoran/baru?kelas=${pending[0].class_id}&tugas=${pending[0].id}`, cta: "Mulai rekam" }
    : !pl && placementOn ? { kind: "placement", title: "Mulai dari tes penempatan", body: "Baca beberapa potongan ayat (±10 menit). Pengajar menilai dan merekomendasikan level yang pas.", href: "/belajar/tes-penempatan", cta: "Mulai tes" }
    : pl && pl.status === "scored" && !progresses.length ? { kind: "placement", title: `Rekomendasi: Level ${plLevel?.number ?? ""} — ${plLevel?.title ?? ""}`, body: "Pilih kelas kelompok atau privat sesuai jadwalmu.", href: "/program", cta: "Pilih kelas" }
    : next ? { kind: "next", title: "Sesi berikutnya", body: `${classTitle(next.class_id)} · ${fmtDateTime(next.start_at, tz)}. Tombol masuk aktif 15 menit sebelum mulai.`, href: `/belajar/kelas/${next.class_id}?tab=sesi`, cta: "Lihat sesi" }
    : !progresses.length ? { kind: "placement", title: "Pilih kelas untuk mulai belajar", body: "Kelas Tahsin Al-Qur'an & Pendidikan Agama Islam untuk anak dan dewasa — jadwal & materi sudah disiapkan.", href: "/program", cta: "Lihat kelas" }
    : recitationOn ? { kind: "idle", title: "Semua tugas beres. Alhamdulillah!", body: "Ulangi materi atau dengarkan kemajuan rekamanmu.", href: "/belajar/setoran", cta: "Riwayat rekaman" }
    : { kind: "idle", title: "Semua beres. Alhamdulillah!", body: "Ulangi materi sesi yang sudah terbuka sambil menunggu sesi berikutnya.", href: `/belajar/kelas/${progresses[0].m.class_id}?tab=sesi`, cta: "Lihat sesi" };

  return (
    <div className="space-y-6">
      <PageHeader title={`Assalamu'alaikum, ${firstName}`} subtitle="Lanjutkan belajar — sedikit demi sedikit, tapi rutin." />
      {typeof sp.err === "string" && <Notice tone="danger">{sp.err === "forbidden" ? "Anda tidak berwenang membuka halaman tersebut." : sp.err}</Notice>}
      {sp.ok === "waitlist" && <Notice tone="ok">Kamu masuk daftar tunggu. Kami kabari bila kursi tersedia.</Notice>}

      <PrimaryAction action={primary} />

      {exams?.map((e) => (
        <Notice key={e.id} tone="warn"><b>Rencana perbaikan:</b> {e.remedial_plan}{e.retake_at && <> · Ujian ulang {fmtDateTime(e.retake_at, tz)}</>}</Notice>
      ))}

      <section className="space-y-4">
        <h2 className="text-lg font-bold">Kelas saya</h2>
        {!progresses.length && <Empty>Belum terdaftar di kelas. <Link href="/program" className="text-brand underline">Lihat program</Link> atau <Link href="/belajar/privat" className="text-brand underline">booking privat</Link>.</Empty>}
        {progresses.map(({ m, p }) => {
          const c = m.classes as unknown as { id: string; title: string; format: string; levels: { number: number; title: string; track: string }; teacher_profiles: { display_name: string } };
          return (
            <Card key={m.class_id}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex gap-1.5"><Badge>{levelLabel(c.levels)}</Badge><Badge>{c.format === "group" ? "Kelompok" : "Privat"}</Badge></div>
                  <h3 className="mt-1 text-lg font-semibold">{c.title}</h3>
                  <p className="text-sm text-muted">{c.teacher_profiles?.display_name}</p>
                </div>
                <Link href={`/belajar/kelas/${c.id}?tab=progres`} className={buttonClass("secondary")}>Detail</Link>
              </div>
              {p && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Meter label="Keterlibatan — seberapa rajin" value={p.engagement.pct} />
                  <Meter label={`Penguasaan — ${masteryLabel(p)}`} value={p.mastery.pct} />
                </div>
              )}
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
        {recitationOn ? (
          <Card>
            <h2 className="font-semibold">Riwayat setoran</h2>
            <p className="mt-2 text-sm text-muted">Dengar kemajuanmu — bandingkan rekaman pertama dan terbaru.</p>
            <Link href="/belajar/setoran" className={buttonClass("secondary", "mt-3")}>Buka riwayat</Link>
          </Card>
        ) : (
          <Card>
            <h2 className="font-semibold">Kelas untuk anak</h2>
            <p className="mt-2 text-sm text-muted">Daftarkan putra-putri usia 3–6 tahun ke kelas Tahsin atau Pendidikan Agama Islam anak.</p>
            <Link href="/wali" className={buttonClass("secondary", "mt-3")}>Kelola profil anak</Link>
          </Card>
        )}
      </section>
    </div>
  );
}
