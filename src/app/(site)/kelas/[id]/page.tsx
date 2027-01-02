import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { buttonClass, Card } from "@/components/ui";
import { criteriaText, type Outcome } from "@/components/outcomes";
import { LessonArt } from "@/components/scenes";
import { IfTrial } from "@/components/trial-cta";
import { getCurriculum, levelHref, levelName, type CurriculumSession } from "@/lib/curriculum";
import { FAMILY_ENABLED, segmentOn } from "@/lib/features";
import { fmtDate, fmtDateTime, groupLabel, idr, levelLabel, segmentLabel, WEEKDAYS } from "@/lib/format";
import { coverTitle } from "@/lib/lesson-visuals";

type Slot = { weekday: number; time: string; minutes?: number };

/** FR-PUB-04: tidak menampilkan link meeting atau data peserta lain. */
export default async function KelasDetail({ params, searchParams }: PageProps<"/kelas/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const peserta = typeof sp.peserta === "string" && /^[0-9a-f-]{36}$/.test(sp.peserta) ? sp.peserta : "";
  const sb = await createClient();
  const { data: c } = await sb
    .from("classes")
    .select("id, title, segment, learning_group, capacity, min_quota, schedule, starts_on, ends_on, session_count, status, levels(number, title, focus, duration_weeks, track, typical_learner, outcomes, programs(title, slug)), teacher_profiles(display_name, bio, method_sanad), products:price_product_id(id, price_idr)")
    .eq("id", id).eq("format", "group").maybeSingle();
  if (!c || !segmentOn(c.segment)) notFound();
  const { data: left } = await sb.rpc("class_seats_left", { p_class: id });
  const lvl = c.levels as unknown as { number: number; title: string; focus: string; duration_weeks: number; track: string; typical_learner: string | null; outcomes: Outcome[]; programs: { title: string; slug: string } | null };
  // Rincian program dari silabus; kelas di luar silabus (khusus/anak) cukup alur sesinya
  const slug = lvl.programs?.slug ?? "";
  const silabus = (await getCurriculum(sb))?.find((p) => p.slug === slug)?.levels.find((l) => l.title === lvl.title);
  const t = c.teacher_profiles as unknown as { display_name: string; bio: string | null; method_sanad: string | null } | null;
  const product = c.products as unknown as { id: string; price_idr: number } | null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      {silabus && <LessonArt program={slug} title={coverTitle(slug, levelName(lvl.title), silabus.sessions)} hint={lvl.focus} className="mb-6 h-48 rounded-4xl sm:h-64" />}
      <h1 className="text-3xl font-bold sm:text-4xl">{c.title}</h1>
      <p className="mt-2 font-semibold text-brand">{[lvl.programs?.title, levelLabel(lvl), FAMILY_ENABLED && segmentLabel(c.segment), groupLabel(c.learning_group)].filter(Boolean).join(", ")}</p>
      <p className="mt-2 text-lg text-ink-2">{lvl.focus}</p>
      {!c.learning_group && c.segment === "adult" && <p className="mt-1 text-muted">Kelas campuran: laki-laki dan perempuan belajar dalam satu kelas.</p>}
      {lvl.typical_learner && <p className="mt-1 text-muted">Cocok untuk: {lvl.typical_learner.charAt(0).toLowerCase() + lvl.typical_learner.slice(1)}.</p>}
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Jadwal</h2>
          <ul className="mt-2 text-sm">{((c.schedule ?? []) as Slot[]).map((s, i) => <li key={i}>{WEEKDAYS[s.weekday]}, {s.time} WIB ({s.minutes ?? 90} menit)</li>)}</ul>
          {c.starts_on && <p className="mt-2 text-sm text-muted">{c.session_count ? <><b className="text-ink">{c.session_count} sesi</b> · </> : null}Mulai {fmtDate(c.starts_on)}{c.ends_on && `, selesai ${fmtDate(c.ends_on)}`}</p>}
        </Card>
        <Card>
          <h2 className="font-semibold">Pengajar</h2>
          <p className="mt-2 text-sm font-medium">{t?.display_name}</p>
          <p className="text-sm text-muted">{t?.bio}</p>
        </Card>
      </div>
      <Suspense fallback={<Card className="mt-4 text-sm text-muted">Memuat alur sesi…</Card>}>
        <Syllabus classId={c.id} program={silabus ? slug : null} hint={lvl.focus} plan={silabus?.sessions ?? []} />
      </Suspense>
      {lvl.outcomes.length > 0 && (
        <Card className="mt-4">
          <h2 className="font-semibold">Yang kamu kuasai setelah lulus</h2>
          <ul className="mt-2 space-y-3 text-sm">{lvl.outcomes.map((o) => <li key={o.key}>{o.outcome} <span className="text-muted">Syarat lulus: {criteriaText(o).toLowerCase()}.</span></li>)}</ul>
        </Card>
      )}
      <Card className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-2xl font-bold">{idr(product?.price_idr ?? 0)}</div>
          <div className="text-sm text-muted">{(left as number) > 0 ? `Sisa ${left} dari ${c.capacity} kursi` : "Kelas penuh"}</div>
        </div>
        {product && (left as number) > 0 ? (
          <Link href={`/belajar/beli/${product.id}?kelas=${c.id}${peserta ? `&peserta=${peserta}` : ""}`} className={buttonClass("cta")}>{c.segment === "child" ? "Daftarkan anak" : "Daftar kelas ini"}</Link>
        ) : (
          <Link href={`/belajar/daftar-tunggu/${c.id}`} className={buttonClass("secondary")}>Masuk daftar tunggu</Link>
        )}
      </Card>
      <IfTrial><p className="mt-4 text-sm">Ragu ini kelas yang pas? <Link href="/belajar/trial" className="font-semibold text-brand hover:underline">Ikuti trial dulu</Link>{lvl.outcomes.length > 0 && lvl.programs && <>, atau <Link href={levelHref(lvl.programs.slug, lvl.title)} className="font-semibold text-brand hover:underline">lihat jadwal lain</Link></>}.</p></IfTrial>
      <p className="mt-4 text-xs text-muted">Kelas dikonfirmasi bila minimal {c.min_quota} peserta terdaftar paling lambat H-3; daftar teman sekelas tampil setelah kelas dikonfirmasi. Bila tidak terpenuhi: penggabungan kelas, jadwal ulang, atau refund. Lihat <Link href="/kebijakan/refund" className="underline">kebijakan refund</Link>.</p>
    </div>
  );
}

/** Silabus publik: judul & ringkasan tiap sesi + tanggal (isi materi hanya untuk peserta). */
async function Syllabus({ classId, program, hint, plan }: { classId: string; program: string | null; hint: string; plan: CurriculumSession[] }) {
  const sb = await createClient();
  const { data } = await sb.rpc("rpc_class_session_outline", { p_class: classId });
  const rows = (data ?? []) as { seq: number; start_at: string | null; title: string; summary: string | null; status: string }[];
  const made = rows.filter((r) => r.status !== "cancelled");
  // Jadwal sesi belum dibuat: tampilkan rencana dari silabus
  const live = made.length ? made : plan.map((s) => ({ ...s, start_at: null }));
  if (!live.length) return null;
  return (
    <Card className="mt-4">
      <h2 className="text-xl font-bold">Materi {live.length} pertemuan</h2>
      <ol className="mt-4 space-y-4">
        {live.map((r) => (
          <li key={r.seq} className="flex items-center gap-4">
            {program ? <LessonArt program={program} title={r.title} hint={hint} className="h-20 w-28 shrink-0 rounded-xl" />
              : <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold tabular-nums text-brand">{r.seq}</span>}
            <div className="min-w-0">
              <p className="text-sm text-muted">Pertemuan {r.seq}{r.start_at && ` · ${fmtDateTime(r.start_at)}`}</p>
              <p className="font-semibold">{r.title}</p>
              {r.summary && <p className="text-muted">{r.summary}</p>}
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}
