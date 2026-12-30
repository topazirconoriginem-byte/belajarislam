import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LessonExplorer } from "@/components/lesson-explorer";
import { criteriaText } from "@/components/outcomes";
import { KELOMPOK, matchSchedule, ScheduleCard, SCHEDULE_SELECT, WAKTU, type ScheduleRow } from "@/components/schedule-card";
import { LessonArt } from "@/components/scenes";
import { IfTrial, TrialCta } from "@/components/trial-cta";
import { buttonClass, cx, Empty } from "@/components/ui";
import { getCurriculum, levelHref, levelName, levelSlug } from "@/lib/curriculum";
import { FAMILY_ENABLED } from "@/lib/features";
import { idr } from "@/lib/format";
import { coverTitle } from "@/lib/lesson-visuals";

async function find(program: string, kelas: string) {
  const programs = await getCurriculum(await createClient());
  if (!programs) return null;
  const p = programs.find((x) => x.slug === program);
  const i = p?.levels.findIndex((l) => levelSlug(l.title) === kelas) ?? -1;
  return p && i >= 0 ? { program: p, level: p.levels[i], prev: p.levels[i - 1], next: p.levels[i + 1] } : undefined;
}

export async function generateMetadata({ params }: PageProps<"/program/[program]/[kelas]">): Promise<Metadata> {
  const { program, kelas } = await params;
  const r = await find(program, kelas);
  return r ? { title: `${r.program.title} ${levelName(r.level.title)}`, description: `${r.level.focus}. ${r.level.session_count} pertemuan.` } : { title: "Kelas" };
}

/** Halaman kelas silabus: isi tiap pertemuan, capaian & syarat lulus, jadwal kelompok, lalu privat. */
export default async function KelasSilabus({ params, searchParams }: PageProps<"/program/[program]/[kelas]">) {
  const { program: slug, kelas } = await params;
  const sp = await searchParams;
  const r = await find(slug, kelas);
  if (r === undefined) notFound();
  if (!r) return <div className="mx-auto max-w-3xl px-4 py-16"><Empty title="Kelas belum bisa dimuat." action={<Link href="/program" className={buttonClass("secondary")}>Ke Daftar Kelas</Link>}>Coba muat ulang halaman beberapa saat lagi.</Empty></div>;
  const { program, level, prev, next } = r;
  const one = (k: string, allowed: object) => (typeof sp[k] === "string" && (sp[k] as string) in allowed ? (sp[k] as string) : "");
  const waktu = one("waktu", WAKTU);
  const kelompok = one("kelompok", KELOMPOK);
  const peserta = FAMILY_ENABLED && typeof sp.peserta === "string" ? sp.peserta : "";
  const sb = await createClient();
  const { data } = await sb.from("classes").select(SCHEDULE_SELECT).eq("format", "group").eq("level_id", level.id).in("status", ["open", "confirmed"]).order("starts_on");
  const all = (data ?? []) as unknown as ScheduleRow[];
  const shown = all.filter((c) => matchSchedule(c, waktu, kelompok));
  const name = levelName(level.title);
  const base = levelHref(program.slug, level.title);
  const href = (patch: Record<string, string>) => {
    const u = new URLSearchParams(Object.entries({ waktu, kelompok, peserta, ...patch }).filter(([, v]) => v));
    return `${base}${u.size ? `?${u}` : ""}#jadwal`;
  };
  const chip = (on: boolean) => cx("inline-flex min-h-11 items-center whitespace-nowrap rounded-full border px-4 text-sm font-semibold", on ? "border-ink bg-ink text-bg" : "border-line bg-surface hover:border-ink/40");
  const filters = (key: "waktu" | "kelompok", current: string, opts: Record<string, string>) =>
    Object.entries(opts).map(([v, text]) => <Link key={v} href={href({ [key]: current === v ? "" : v })} scroll={false} aria-current={current === v ? "true" : undefined} className={chip(current === v)}>{text}</Link>);
  const wrap = "mx-auto max-w-7xl px-4 sm:px-6 lg:px-8";

  return (
    <>
      <header className={`${wrap} pb-8 pt-8 sm:pb-10 sm:pt-12`}>
        <nav aria-label="Jejak halaman" className="text-sm text-muted"><Link href="/program" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">Daftar Kelas</Link> <span aria-hidden>/</span> <Link href={`/program?program=${program.slug}`} className="inline-flex min-h-11 items-center hover:text-ink hover:underline">{program.title}</Link></nav>
        <div className="mt-2 grid items-center gap-8 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <h1 className="text-4xl font-extrabold sm:text-6xl">{name}</h1>
            <p className="mt-3 max-w-[56ch] text-lg text-ink-2">{level.focus}.</p>
            {level.learner && <p className="mt-1 text-muted">Cocok untuk: {level.learner.charAt(0).toLowerCase() + level.learner.slice(1)}. {level.session_count} pertemuan{level.weeks ? `, sekitar ${level.weeks} pekan` : ""}.</p>}
          <div className="mt-6 flex flex-wrap items-center gap-5">
            <p><span className="block text-sm text-muted">Kelompok mulai</span><span className="font-display text-2xl font-extrabold tabular-nums">{idr(level.group_price)}</span></p>
            <a href="#jadwal" className={buttonClass("cta", "min-h-12 px-6")}>Pilih jadwal</a>
          </div>
          </div>
          <LessonArt program={program.slug} title={coverTitle(program.slug, name, level.sessions)} hint={level.focus} className="h-56 rounded-4xl sm:h-72" />
        </div>
      </header>

      <section aria-label="Isi tiap pertemuan" className="overflow-hidden bg-deep pb-12 pt-8 text-deep-ink sm:pb-16 sm:pt-10">
        <h2 className={`${wrap} text-2xl font-bold sm:text-3xl`}>Isi tiap pertemuan</h2>
        <LessonExplorer single programs={[{ ...program, levels: [level] }]} />
      </section>

      <section className={`${wrap} grid gap-6 py-12 sm:py-16 lg:grid-cols-[1fr_2fr]`}>
        <h2 className="text-2xl font-bold sm:text-3xl">Yang kamu kuasai setelah lulus</h2>
        <ul className="space-y-6">
          {level.outcomes.map((o) => (
            <li key={o.key}><h3 className="text-lg font-bold">{o.title}</h3><p className="mt-1 max-w-[65ch] text-lg text-ink-2">{o.outcome}</p><p className="mt-1 text-muted">Syarat lulus: {criteriaText(o).toLowerCase()}.</p></li>
          ))}
        </ul>
      </section>

      <section id="jadwal" className="scroll-mt-16 bg-sand">
        <div className={`${wrap} py-12 sm:py-16`}>
          <h2 className="text-2xl font-bold sm:text-3xl">Jadwal kelompok</h2>
          <p className="mt-1 text-muted">4–10 peserta, lewat Zoom.</p>
          {all.length > 1 && <div className="mt-5 flex flex-wrap gap-2">{filters("kelompok", kelompok, KELOMPOK)}{filters("waktu", waktu, WAKTU)}</div>}
          {shown.length > 0 ? <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{shown.map((c) => <ScheduleCard key={c.id} c={c} peserta={peserta} />)}</div>
            : <div className="mt-5"><Empty title={all.length ? "Tidak ada jadwal yang cocok." : "Jadwal segera dibuka."} action={all.length ? <Link href={href({ waktu: "", kelompok: "" })} scroll={false} className={buttonClass("secondary")}>Lihat semua jadwal</Link> : undefined}>{all.length ? "Coba waktu atau kelompok lain, atau ambil privat." : "Kelas ini sudah bisa diambil secara privat."}</Empty></div>}

          {level.private && (
            <div id="privat" className="mt-6 flex scroll-mt-24 flex-wrap items-center justify-between gap-5 rounded-3xl border border-line bg-surface p-6">
              <div>
                <h2 className="text-xl font-bold">Privat 1-on-1</h2>
                <p className="mt-1 max-w-[56ch] text-muted">Materi yang sama, berdua dengan pengajar. {level.session_count} pertemuan{level.private.minutes ? ` × ${level.private.minutes} menit` : ""}. Admin menyepakati jadwalnya denganmu setelah pembayaran dikonfirmasi.</p>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <span className="font-display text-2xl font-extrabold tabular-nums">{idr(level.private.price)}</span>
                <Link href={`/belajar/beli/${level.private.product_id}${peserta ? `?peserta=${peserta}` : ""}`} className={buttonClass("secondary")}>Ambil privat</Link>
              </div>
            </div>
          )}
        </div>
      </section>

      <IfTrial><section className={`${wrap} flex flex-wrap items-center justify-between gap-6 py-12`}>
        <div><h2 className="text-2xl font-bold">Ragu ini kelas yang pas?</h2><p className="mt-1 text-muted">Ikuti trial. Pengajar mengenali kondisimu dan menyarankan kelasnya.</p></div>
        <TrialCta variant="secondary" />
      </section></IfTrial>
      {(prev || next) && (
        <nav aria-label="Kelas lain" className={`${wrap} flex flex-wrap justify-between gap-x-6 border-t border-line py-4 font-semibold text-brand`}>
          {prev ? <Link href={levelHref(program.slug, prev.title)} className="inline-flex min-h-11 items-center hover:underline">← {levelName(prev.title)}</Link> : <span />}
          {next && <Link href={levelHref(program.slug, next.title)} className="inline-flex min-h-11 items-center hover:underline">{levelName(next.title)} →</Link>}
        </nav>
      )}
    </>
  );
}
