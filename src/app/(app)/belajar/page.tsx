import Link from "next/link";
import { requireViewer, hasRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buttonClass, Empty, Notice, PageHeader, Stat } from "@/components/ui";
import { type Progress } from "@/components/progress";
import { categoryFor } from "@/components/category";
import { CourseCard } from "@/components/learning";
import { ActionList, DashboardGrid, PrimaryAction, RailCard, type ActionItem, type Primary } from "@/components/primary-action";
import { FAMILY_ENABLED, MEMORIZATION_ENABLED, PRIVATE_CREDITS_ENABLED } from "@/lib/features";
import { fmtDateTime, idr, levelLabel, nowMs } from "@/lib/format";
import { levelHref } from "@/lib/curriculum";
import { settingBool } from "@/lib/settings";
import { getTrialOffer } from "@/lib/trial";
import { redirect } from "next/navigation";

/** FR-LRN-01 / FR-PRG-02: level saya, apa berikutnya, kapan sesi berikutnya, kompetensi yang perlu diperbaiki. */
export default async function BelajarPage({ searchParams }: PageProps<"/belajar">) {
  const v = await requireViewer();
  if (hasRole(v, "guardian") && !hasRole(v, "learner")) redirect("/wali");
  const sp = await searchParams;
  const sb = await createClient();
  const tz = v.profile.timezone;

  // Kelas trial punya jalurnya sendiri (tabel trials), tidak dihitung sebagai kelas
  const { data: memberships } = await sb
    .from("class_members")
    .select("class_id, status, classes!inner(id, title, format, teacher_id, level_id, levels(number, title, track, programs(slug)), teacher_profiles(display_name))")
    .eq("classes.purpose", "regular").eq("user_id", v.userId).in("status", ["active", "completed"]);
  const classIds = (memberships ?? []).map((m) => m.class_id);

  const [{ data: recAvail }, placementOn, { count: memoDone }, { data: trials }, offer] = await Promise.all([
    sb.rpc("recitation_available_for", { p_user: v.userId }), settingBool(sb, "feature.placement_test", false),
    sb.from("memorization_progress").select("item_id", { count: "exact", head: true }).eq("user_id", v.userId).in("status", ["lancar", "mutqin"]),
    sb.from("trials").select("id, status, order_id, recommended_format, sessions(id, start_at, end_at), levels:recommended_level_id(title, programs(slug)), classes:recommended_class_id(id, title)")
      .eq("user_id", v.userId).order("created_at", { ascending: false }).limit(1),
    getTrialOffer(sb),
  ]);
  type Trial = { status: string; order_id: string; recommended_format: string | null; sessions: { id: string; start_at: string; end_at: string } | null; levels: { title: string; programs: { slug: string } | null } | null; classes: { id: string; title: string } | null };
  const trial = trials?.[0] as unknown as Trial | undefined;
  const trialSes = trial?.status === "scheduled" ? trial.sessions : null;
  const recitationOn = !!recAvail;
  const [{ data: sessions }, { data: assignments }, { data: subs }, { data: placement }, { data: certs }, { data: exams }, { data: unpaid }] = await Promise.all([
    sb.from("sessions").select("id, class_id, start_at, end_at, status").in("class_id", classIds.length ? classIds : ["00000000-0000-0000-0000-000000000000"])
      .eq("status", "scheduled").gte("end_at", new Date().toISOString()).order("start_at").limit(5),
    sb.from("assignments").select("id, class_id, title, due_at, is_exam").in("class_id", classIds.length ? classIds : ["00000000-0000-0000-0000-000000000000"]).order("due_at"),
    sb.from("recitation_submissions").select("id, assignment_id, status, created_at").eq("user_id", v.userId).neq("status", "draft"),
    sb.from("placement_tests").select("id, status, placement_results(recommended_level_id, recommended_format, levels:recommended_level_id(number, title, track), classes:recommended_class_id(id, title))").eq("user_id", v.userId).order("created_at", { ascending: false }).limit(1),
    sb.from("certificates").select("number, level_title, issued_at").eq("learner_id", v.userId).is("revoked_at", null),
    sb.from("level_exams").select("id, class_id, status, remedial_plan, retake_at").eq("learner_id", v.userId).eq("status", "rejected"),
    sb.from("orders").select("id, number, total_idr, expires_at").eq("buyer_id", v.userId).eq("status", "pending").gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }),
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
  const pl = placementOn ? placement?.[0] : undefined;
  const firstName = v.profile.full_name.split(" ")[0];
  const classTitle = (id: string) => (memberships?.find((m) => m.class_id === id)?.classes as unknown as { title: string })?.title ?? "";
  const redo = pending.find((a) => subByAsg.get(a.id) === "needs_redo");
  const plRes = (pl?.placement_results as unknown as { recommended_format: string | null; levels: { number: number; title: string; track: string }; classes: { id: string; title: string } | null }[] | undefined)?.[0];
  const plLevel = plRes?.levels;
  const plHref = plRes?.classes ? `/kelas/${plRes.classes.id}` : plRes?.recommended_format === "private" ? "/program?format=privat" : "/program";
  const plBody = plRes?.classes ? `Pengajar merekomendasikan kelas ${plRes.classes.title}.` : plRes?.recommended_format === "private" ? "Pengajar menyarankan mulai dari kelas privat 1-on-1." : "Pilih kelas kelompok atau privat sesuai jadwalmu.";
  // Satu aksi prioritas: sesi segera → setoran perlu ulang → setoran tertunda → tes penempatan → sesi berikutnya
  const soon = next && new Date(next.start_at).getTime() - nowMs() < 15 * 60_000;
  const primary: Primary =
    soon && next ? { kind: "live", title: "Sesi dimulai sebentar lagi", body: `${classTitle(next.class_id)} · ${fmtDateTime(next.start_at, tz)}`, href: `/api/sesi/${next.id}/masuk`, cta: "Masuk kelas sekarang", external: true }
    : trialSes && new Date(trialSes.start_at).getTime() - nowMs() < 15 * 60_000 && new Date(trialSes.end_at).getTime() > nowMs() ? { kind: "live", title: "Trial kelasmu dimulai sebentar lagi", body: `${fmtDateTime(trialSes.start_at, tz)} lewat Zoom.`, href: `/api/sesi/${trialSes.id}/masuk`, cta: "Masuk trial", external: true }
    : redo ? { kind: "redo", title: "Ada rekaman yang perlu diulang", body: `${redo.title} — dengarkan catatan pengajar, lalu rekam ulang.`, href: `/belajar/setoran/baru?kelas=${redo.class_id}&tugas=${redo.id}`, cta: "Rekam ulang" }
    : pending[0] ? { kind: "submit", title: "Rekam bacaanmu (setoran)", body: `${pending[0].title}${pending[0].due_at ? ` · tenggat ${fmtDateTime(pending[0].due_at, tz)}` : ""}${pending.length > 1 ? ` · +${pending.length - 1} tugas lain` : ""}`, href: `/belajar/setoran/baru?kelas=${pending[0].class_id}&tugas=${pending[0].id}`, cta: "Mulai rekam" }
    : unpaid?.[0] ? { kind: "pay", title: trial?.order_id === unpaid[0].id ? "Bayar trial agar jadwalmu aman" : "Selesaikan pembayaranmu", body: `Pesanan ${unpaid[0].number} sebesar ${idr(unpaid[0].total_idr)}${unpaid[0].expires_at ? `, sebelum ${fmtDateTime(unpaid[0].expires_at, tz)}` : ""}.`, href: `/belajar/transaksi/${unpaid[0].id}`, cta: "Lihat cara bayar" }
    : trialSes && new Date(trialSes.end_at).getTime() > nowMs() ? { kind: "next", title: "Trial kelasmu sudah terjadwal", body: `${fmtDateTime(trialSes.start_at, tz)}. Tombol masuk aktif 15 menit sebelum mulai.`, href: "/belajar/trial", cta: "Lihat trial" }
    : trialSes && !progresses.length ? { kind: "next", eyebrow: "Menunggu pengajar", title: "Pengajar sedang menulis saran kelasmu", body: "Kami kabari lewat email dan WhatsApp. Sambil menunggu, lihat-lihat kelas dulu.", href: "/program", cta: "Lihat daftar kelas" }
    : trial?.status === "completed" && trial.levels && !progresses.length ? { kind: "placement", title: `Saran pengajar: ${levelLabel({ title: trial.levels.title, track: "standard" })}`, body: trial.classes ? `Jadwal yang disarankan: ${trial.classes.title}.` : trial.recommended_format === "private" ? "Pengajar menyarankan kelas privat 1-on-1." : "Pilih jadwal kelas kelompok yang cocok denganmu.", href: trial.classes ? `/kelas/${trial.classes.id}` : trial.levels.programs ? levelHref(trial.levels.programs.slug, trial.levels.title) : "/program", cta: "Lihat kelasnya", secondary: { href: "/belajar/trial", label: "Baca catatan pengajar" } }
    : offer && !progresses.length && !memberships?.length ? { kind: "placement", title: "Mulai dengan trial kelas", body: `${offer.minutes} menit berdua dengan pengajar, ${idr(offer.price_idr)}. Kamu mencoba belajar, pengajar menyarankan kelas yang pas.`, href: "/belajar/trial", cta: "Pilih jadwal trial", secondary: { href: "/program", label: "Langsung pilih kelas" } }
    : !pl && placementOn ? { kind: "placement", title: "Kenalan dulu, yuk — tes penempatan", body: "Ngobrol singkat lalu bacakan Surat Al-Fatihah (±5 menit). Pengajar mendengarkan dan merekomendasikan kelas yang pas — tanpa malu.", href: "/belajar/tes-penempatan", cta: "Mulai tes" }
    : pl && pl.status === "in_progress" && !progresses.length ? { kind: "placement", title: "Lanjutkan tes penempatanmu", body: "Tinggal sedikit lagi — bacakan Surat Al-Fatihah agar pengajar bisa merekomendasikan kelas.", href: "/belajar/tes-penempatan", cta: "Lanjutkan" }
    : pl && pl.status === "submitted" && !progresses.length ? { kind: "placement", eyebrow: "Menunggu pengajar", title: "Bacaanmu sedang didengarkan pengajar", body: "Rekomendasi kelas dikirim dalam 48 jam lewat email/WhatsApp. Sambil menunggu, lihat-lihat kelas dulu.", href: "/program", cta: "Lihat kelas" }
    : pl && pl.status === "scored" && !progresses.length ? { kind: "placement", title: `Rekomendasi: ${levelLabel(plLevel)}`, body: plBody, href: plHref, cta: plRes?.classes ? "Lihat kelas rekomendasi" : "Pilih kelas" }
    : next ? { kind: "next", title: "Sesi berikutnya", body: `${classTitle(next.class_id)} · ${fmtDateTime(next.start_at, tz)}. Tombol masuk aktif 15 menit sebelum mulai.`, href: `/belajar/kelas/${next.class_id}?tab=sesi`, cta: "Lihat sesi" }
    : !progresses.length ? { kind: "placement", title: "Pilih kelas untuk mulai belajar", body: "Kelas Tahsin Al-Qur'an & Agama Islam — jadwal & materi sudah disiapkan.", href: "/program", cta: "Lihat kelas" }
    : recitationOn ? { kind: "idle", title: "Semua tugas beres. Alhamdulillah!", body: "Ulangi materi atau dengarkan kemajuan rekamanmu.", href: "/belajar/setoran", cta: "Riwayat rekaman" }
    : { kind: "idle", title: "Semua beres. Alhamdulillah!", body: "Ulangi materi sesi yang sudah terbuka sambil menunggu sesi berikutnya.", href: `/belajar/kelas/${progresses[0].m.class_id}?tab=sesi`, cta: "Lihat sesi" };

  // Sisa tugas setelah aksi utama (tidak menduplikasi yang sudah jadi kartu utama)
  const primaryTask = primary.kind === "redo" ? redo?.id : primary.kind === "submit" ? pending[0]?.id : undefined;
  const todo: ActionItem[] = [
    ...(unpaid ?? []).slice(primary.kind === "pay" ? 1 : 0).map((o) => ({ key: o.id, title: `Pembayaran ${o.number}`, meta: idr(o.total_idr), href: `/belajar/transaksi/${o.id}`, cta: "Bayar", tone: "normal" as const })),
    ...pending.filter((a) => a.id !== primaryTask).map((a) => {
      const isRedo = subByAsg.get(a.id) === "needs_redo";
      return { key: a.id, title: a.title, meta: <>{classTitle(a.class_id)}{a.due_at && <> · tenggat {fmtDateTime(a.due_at, tz)}</>}</>, href: `/belajar/setoran/baru?kelas=${a.class_id}&tugas=${a.id}`, cta: isRedo ? "Rekam ulang" : "Rekam", tone: isRedo ? "urgent" as const : "normal" as const };
    }),
    ...(exams ?? []).map((e) => ({ key: e.id, title: "Rencana perbaikan uji capaian", meta: <>{e.remedial_plan}{e.retake_at && <> · ujian ulang {fmtDateTime(e.retake_at, tz)}</>}</>, href: recitationOn ? "/belajar/setoran" : `/belajar/kelas/${e.class_id}?tab=progres`, cta: "Lihat", tone: "urgent" as const })),
  ];

  return (
    <div className="space-y-5">
      <PageHeader title={`Assalamu'alaikum, ${firstName}`} subtitle="Lanjutkan belajar — sedikit demi sedikit, tapi rutin." />
      {typeof sp.err === "string" && <Notice tone="danger">{sp.err === "forbidden" ? "Anda tidak berwenang membuka halaman tersebut." : sp.err}</Notice>}
      {sp.ok === "waitlist" && <Notice tone="ok">Kamu masuk daftar tunggu. Kami kabari bila kursi tersedia.</Notice>}

      <PrimaryAction action={primary} />

      {/* Ringkasan belajar (KPI §22) — hanya angka yang berguna bagi peserta */}
      <section aria-label="Ringkasan belajar" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Kelas aktif" value={progresses.length} />
        <Stat label="Tugas tertunda" value={pending.length} />
        {MEMORIZATION_ENABLED ? <Stat label="Hafalan lancar" value={memoDone ?? 0} /> : <Stat label="Kelas selesai" value={(memberships ?? []).filter((m) => m.status === "completed").length} />}
        <Stat label="Sertifikat" value={certs?.length ?? 0} />
      </section>

      <DashboardGrid
        main={<>
          {todo.length > 0 && <ActionList items={todo} />}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold">Kelas saya</h2>
              <Link href="/program" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand hover:underline">+ Tambah kelas</Link>
            </div>
            {!progresses.length && (
              <Empty title="Belum ada kelas yang kamu ikuti."
                action={<Link href="/program" className={buttonClass("secondary")}>Jelajahi Kelas</Link>}>
                Temukan kelas yang sesuai dengan tujuan belajarmu, atau <Link href="/program?format=privat" className="font-semibold text-brand underline-offset-4 hover:underline">ambil kelasnya secara privat</Link>.
              </Empty>
            )}
            <div className="grid gap-4 md:grid-cols-2">
              {progresses.map(({ m, p }) => {
                const c = m.classes as unknown as { id: string; title: string; format: string; levels: { number: number; title: string; track: string; programs: { slug: string } | null }; teacher_profiles: { display_name: string } };
                const nextHere = sessions?.find((s) => s.class_id === c.id);
                return (
                  <CourseCard key={m.class_id} href={`/belajar/kelas/${c.id}?tab=sesi`}
                    category={categoryFor(c.levels?.programs?.slug, c.levels?.title, c.title) ?? "tahsin"}
                    eyebrow={levelLabel(c.levels)} title={c.title} subtitle={c.teacher_profiles?.display_name}
                    meta={[
                      { icon: "calendar", text: nextHere ? fmtDateTime(nextHere.start_at, tz) : "Belum ada sesi terjadwal" },
                      { icon: c.format === "group" ? "users" : "user", text: c.format === "group" ? "Kelas kelompok" : "Privat 1-on-1" },
                    ]}
                    progress={p?.engagement.pct ?? null} progressLabel="Keterlibatan — seberapa rajin"
                    footer={p && <span className="text-xs text-muted">Penguasaan: <b className="text-ink">{p.mastery.pct == null ? "belum dinilai" : `${Math.round(p.mastery.pct)}%`}</b></span>}
                    cta="Lanjutkan" />
                );
              })}
            </div>
          </section>
        </>}
        rail={<>
          <RailCard title="Jadwal terdekat">
            {sessions?.length ? (
              <ul className="space-y-1 text-sm">{sessions.map((s) => (
                <li key={s.id}><Link href={`/belajar/kelas/${s.class_id}?tab=sesi`} className="block rounded-xl px-2 py-1.5 hover:bg-brand-soft"><span className="block font-semibold">{fmtDateTime(s.start_at, tz)}</span><span className="block truncate text-muted">{classTitle(s.class_id)}</span></Link></li>
              ))}</ul>
            ) : <p className="text-sm text-muted">Belum ada sesi terjadwal.</p>}
            {PRIVATE_CREDITS_ENABLED && <Link href="/belajar/privat" className="mt-2 flex min-h-11 items-center text-sm font-semibold text-brand hover:underline">Booking sesi privat →</Link>}
          </RailCard>
          {MEMORIZATION_ENABLED && <RailCard title="Hafalan">
            <p className="text-sm text-muted">{memoDone ? `${memoDone} hafalan sudah lancar.` : "Doa harian, juz 30, dan surat pilihan — pantau hafalanmu."}</p>
            <Link href="/belajar/hafalan" className={buttonClass("secondary", "mt-3 w-full")}>Buka hafalan</Link>
          </RailCard>}
          <RailCard title="Sertifikat level">
            {certs?.length ? <ul className="space-y-1 text-sm">{certs.map((c) => <li key={c.number}><Link className="text-brand underline" href={`/sertifikat/${encodeURIComponent(c.number)}`}>{c.level_title}</Link></li>)}</ul>
              : <p className="text-sm text-muted">Sertifikat penyelesaian terbit setelah semua capaian kelas lulus.</p>}
          </RailCard>
          {recitationOn ? (
            <RailCard title="Riwayat setoran">
              <p className="text-sm text-muted">Dengar kemajuanmu — bandingkan rekaman pertama dan terbaru.</p>
              <Link href="/belajar/setoran" className={buttonClass("secondary", "mt-3 w-full")}>Buka riwayat</Link>
            </RailCard>
          ) : FAMILY_ENABLED && (
            <RailCard title="Kelas untuk anak">
              <p className="text-sm text-muted">Daftarkan putra-putri usia 3–6 tahun ke kelas Tahsin atau Agama Islam anak.</p>
              <Link href="/wali" className={buttonClass("secondary", "mt-3 w-full")}>Kelola profil anak</Link>
            </RailCard>
          )}
        </>}
      />
    </div>
  );
}
