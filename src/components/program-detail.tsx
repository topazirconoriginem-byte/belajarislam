import Link from "next/link";
import { levelHref, levelName, type CurriculumLevel, type CurriculumProgram } from "@/lib/curriculum";
import { fmtDate, groupLabel, idr } from "@/lib/format";
import { coverTitle, PROGRAM_AREAS, TIER_INTRO, tierOf, TIERS } from "@/lib/lesson-visuals";
import { CATEGORIES, categoryStyle } from "./category";
import { Icon } from "./icons";
import { MosqueSkyline, QuranRehal } from "./illustrations";
import { criteriaText } from "./outcomes";
import { LessonArt } from "./scenes";
import { scheduleText, type ScheduleRow } from "./schedule-card";
import { buttonClass, cx } from "./ui";

export const PROGRAM_PITCH: Record<string, string> = {
  tahsin: "Dari mengenal huruf pertama sampai membaca ayat dengan tartil. Pengajar mencontohkan, kamu menirukan, lalu bacaanmu dibetulkan saat itu juga.",
  pai: "Dari rukun iman dan praktik shalat sampai muamalah sehari-hari. Dipelajari lewat penjelasan, praktik, dan contoh kasus.",
};

const sessionsOf = (p: CurriculumProgram) => p.levels.reduce((n, l) => n + l.session_count, 0);

/** Gambar sampul program: mushaf untuk Tahsin, masjid untuk Agama Islam. */
export function ProgramArt({ slug, className }: { slug: string; className?: string }) {
  return (
    <div style={categoryStyle(slug === "tahsin" ? "tahsin" : "pai")} className={cx("relative isolate flex items-end justify-center overflow-hidden bg-[var(--cat-soft)]", className)} aria-hidden>
      <div className="khatam absolute inset-0 -z-10 opacity-70" />
      {slug === "tahsin" ? <>
        <span dir="rtl" className="absolute inset-x-0 top-5 flex justify-around px-4 font-[family-name:var(--font-naskh)] text-5xl leading-[1.6] text-[var(--cat)] opacity-60 sm:text-6xl sm:leading-[1.6]"><span>ا</span><span className="mt-6">ب</span><span>ت</span><span className="mt-6">ث</span><span>ج</span></span>
        <QuranRehal className="h-[58%]" />
      </> : <>
        <svg viewBox="0 0 300 120" className="absolute inset-x-0 top-4 mx-auto w-[86%] max-w-lg" style={{ color: "var(--accent)" }}>
          <path d="M74 66a28 28 0 1 1-22-42 22 22 0 1 0 22 42Z" fill="currentColor" />
          {[[130, 26, 1], [196, 48, 2], [248, 20, 2], [226, 82, 1], [104, 78, 1]].map(([x, y, k]) => <path key={x} d="M0-5 1-1 5 0 1 1 0 5-1 1-5 0-1-1Z" transform={`translate(${x} ${y}) scale(${k})`} fill="currentColor" />)}
        </svg>
        <MosqueSkyline className="relative w-[86%] max-w-lg" />
      </>}
    </div>
  );
}

/** Bidang belajar program beserta kelas tempatnya diajarkan. */
export function ProgramAreas({ slug, className }: { slug: string; className?: string }) {
  return (
    <ul className={className}>
      {(PROGRAM_AREAS[slug] ?? []).map((a) => (
        <li key={a.title} style={categoryStyle(a.category)} className="flex gap-3.5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--cat-soft)] text-[var(--cat)]"><Icon name={a.icon ?? CATEGORIES[a.category].icon} size={22} /></span>
          <div><h3 className="font-bold">{a.title} <span className="text-sm font-normal text-muted">{a.levels}</span></h3><p className="mt-0.5 text-muted">{a.body}</p></div>
        </li>
      ))}
    </ul>
  );
}

/** Kartu program di beranda. */
export function ProgramCard({ p }: { p: CurriculumProgram }) {
  return (
    <article className="relative flex flex-col overflow-hidden rounded-4xl border border-line bg-surface transition-shadow duration-200 hover:shadow-md">
      <ProgramArt slug={p.slug} className="h-52 sm:h-60" />
      <div className="flex flex-1 flex-col p-6 sm:p-8">
        <h3 className="text-2xl font-bold sm:text-3xl">{p.title}</h3>
        <p className="mt-2 text-lg text-ink-2">{PROGRAM_PITCH[p.slug] ?? p.summary}</p>
        <ProgramAreas slug={p.slug} className="mt-6 space-y-4" />
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-7">
          <p className="font-semibold">{p.levels.length} kelas, {sessionsOf(p)} pertemuan</p>
          <Link href={`/program?program=${p.slug}`} className="inline-flex min-h-11 items-center font-semibold text-brand after:absolute after:inset-0 hover:underline">Lihat rincian program →</Link>
        </div>
      </div>
    </article>
  );
}

/** Satu jadwal terbuka, ringkas, di dalam kartu kelasnya. */
function OpenSlot({ c, suffix }: { c: ScheduleRow; suffix: string }) {
  return (
    <li><Link href={`/kelas/${c.id}${suffix}`} className="flex min-h-14 items-center gap-3 rounded-xl border border-line px-4 py-2 transition-colors hover:border-brand hover:bg-brand-soft">
      <Icon name="calendar" size={20} className="shrink-0 text-brand" />
      <span className="min-w-0 flex-1"><b className="block">{scheduleText(c.schedule) || c.title}</b><span className="text-sm text-muted">{[groupLabel(c.learning_group), c.starts_on && `mulai ${fmtDate(c.starts_on)}`, c.teacher_profiles?.display_name].filter(Boolean).join(", ")}</span></span>
      <span className="text-sm font-semibold text-brand">Daftar →</span>
    </Link></li>
  );
}

/** Satu kelas: silabus lengkap (tiap pertemuan, topik, hasil & syarat lulus) selalu tampil, ada atau tidak ada jadwal. */
function LevelCard({ program, l, open, suffix, hash }: { program: string; l: CurriculumLevel; open: ScheduleRow[]; suffix: string; hash: string }) {
  const name = levelName(l.title);
  const href = `${levelHref(program, l.title)}${suffix}`;
  return (
    <article className="flex w-full flex-col overflow-hidden rounded-4xl border border-line bg-surface">
      <LessonArt program={program} title={coverTitle(program, name, l.sessions)} hint={l.focus} className="h-44" />
      <div className="flex flex-1 flex-col p-5 sm:p-7">
        <h4 className="text-2xl font-bold"><Link href={href} className="hover:text-brand">{name}</Link></h4>
        {l.learner && <p className="mt-1 text-ink-2">Cocok untuk: {l.learner.charAt(0).toLowerCase() + l.learner.slice(1)}</p>}

        <h5 className="mt-6 font-bold">Silabus {l.session_count} pertemuan <span className="font-normal text-muted">{l.weeks ? `sekitar ${l.weeks} pekan` : ""}</span></h5>
        <ol className="mt-3 space-y-3.5">
          {l.sessions.map((s) => {
            const topics = s.topics.filter((t) => t.toLowerCase() !== s.title.toLowerCase());
            return (
              <li key={s.seq} className="flex gap-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-bold tabular-nums text-brand">{s.seq}</span>
                <div><p className="font-semibold">{s.title}</p>{s.summary && <p className="text-[0.9375rem] text-muted">{s.summary}</p>}
                  {topics.length > 0 && <p className="mt-0.5 text-sm text-muted">Topik: {topics.join(", ")}</p>}</div>
              </li>
            );
          })}
        </ol>

        <div className="mt-6 rounded-2xl bg-accent-soft p-4">
          <h5 className="font-bold">Setelah lulus, kamu bisa</h5>
          <ul className="mt-1.5 space-y-2.5 text-[0.9375rem]">{l.outcomes.map((o) => <li key={o.key}>{o.outcome} <span className="text-ink-2"><b>Syarat lulus:</b> {criteriaText(o).toLowerCase()}.</span></li>)}</ul>
        </div>

        <div className="mt-auto pt-6">
          <h5 className="font-bold">Jadwal kelompok</h5>
          {open.length > 0 ? <ul className="mt-2 space-y-2">{open.map((c) => <OpenSlot key={c.id} c={c} suffix={suffix} />)}</ul>
            : <p className="mt-1 text-muted">Belum dibuka. Kelas ini bisa diambil privat sekarang.</p>}
          <div className="mt-5 flex flex-wrap items-end justify-between gap-4 border-t border-line pt-5">
            <dl className="flex gap-7">
              <div><dt className="text-sm text-muted">Kelompok</dt><dd className="font-display text-lg font-extrabold tabular-nums">{idr(l.group_price)}</dd></div>
              {l.private && <div><dt className="text-sm text-muted">Privat</dt><dd className="font-display text-lg font-extrabold tabular-nums">{idr(l.private.price)}</dd></div>}
            </dl>
            <Link href={`${href}${hash}`} className={buttonClass("secondary")}>Lihat kelas</Link>
          </div>
        </div>
      </div>
    </article>
  );
}

/** Satu program di Daftar Kelas: gambaran umum, lalu subbagian Pemula → Menengah → Akhir. `levels` sudah disaring. */
export function ProgramDetail({ p, levels, openBy, suffix = "", hash = "" }: { p: CurriculumProgram; levels: CurriculumLevel[]; openBy: (levelId: string) => ScheduleRow[]; suffix?: string; hash?: string }) {
  const tiers = TIERS.map((t) => ({ t, list: levels.filter((l) => tierOf(levelName(l.title)) === t) })).filter((x) => x.list.length);
  return (
    <section id={p.slug} aria-labelledby={`prog-${p.slug}`} className="scroll-mt-24">
      <div className="overflow-hidden rounded-4xl border border-line bg-surface lg:grid lg:grid-cols-[1fr_1.35fr]">
        <ProgramArt slug={p.slug} className="h-56 lg:h-auto" />
        <div className="p-6 sm:p-9">
          <h2 id={`prog-${p.slug}`} className="text-3xl font-bold sm:text-4xl">{p.title}</h2>
          <p className="mt-3 max-w-[58ch] text-lg text-ink-2">{PROGRAM_PITCH[p.slug] ?? p.summary}</p>
          <p className="mt-3 font-semibold">{p.levels.length} kelas berurutan, {sessionsOf(p)} pertemuan, 60 menit tiap pertemuan</p>
          <ProgramAreas slug={p.slug} className={cx("mt-6 grid gap-x-8 gap-y-5", (PROGRAM_AREAS[p.slug]?.length ?? 0) > 3 && "xl:grid-cols-2")} />
        </div>
      </div>
      {tiers.map(({ t, list }) => (
        <section key={t} id={`${p.slug}-${t.toLowerCase()}`} aria-labelledby={`tier-${p.slug}-${t}`} className="scroll-mt-24 pt-12">
          <h3 id={`tier-${p.slug}-${t}`} className="text-2xl font-bold sm:text-3xl">{t} <span className="sr-only">{p.title}</span></h3>
          <p className="mt-1.5 max-w-[65ch] text-lg text-muted">{TIER_INTRO[p.slug]?.[t]}</p>
          <ol className="mt-5 grid gap-5 lg:grid-cols-2">
            {list.map((l) => <li key={l.id} className="flex"><LevelCard program={p.slug} l={l} open={openBy(l.id)} suffix={suffix} hash={hash} /></li>)}
          </ol>
        </section>
      ))}
    </section>
  );
}
