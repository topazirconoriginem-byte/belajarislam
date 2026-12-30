import Link from "next/link";
import { levelHref, levelName, type CurriculumLevel, type CurriculumProgram } from "@/lib/curriculum";
import { fmtDate, groupLabel, idr } from "@/lib/format";
import { coverTitle, PROGRAM_AREAS, TIER_INTRO, tierOf, TIERS } from "@/lib/lesson-visuals";
import { categoryStyle } from "./category";
import { Icon } from "./icons";
import { MosqueSkyline } from "./illustrations";
import { ArchLine } from "./motifs";
import { criteriaText } from "./outcomes";
import { LessonArt } from "./scenes";
import { scheduleText, type ScheduleRow } from "./schedule-card";
import { buttonClass, cx } from "./ui";

export const PROGRAM_PITCH: Record<string, string> = {
  tahsin: "Dari mengenal huruf pertama sampai membaca ayat dengan tartil. Pengajar mencontohkan, kamu menirukan, lalu bacaanmu dibetulkan saat itu juga.",
  pai: "Dari rukun iman dan praktik shalat sampai muamalah sehari-hari. Dipelajari lewat penjelasan, praktik, dan contoh kasus.",
};

const sessionsOf = (p: CurriculumProgram) => p.levels.reduce((n, l) => n + l.session_count, 0);

/** Sembilan huruf pertama, urut dari kanan. Satu huruf disorot sebagai titik mulai. */
const LETTERS = ["ا", "ب", "ت", "ث", "ج", "ح", "خ", "د", "ذ"];

/** Gambar sampul program: huruf hijaiyah untuk Tahsin, masjid dalam lengkung mihrab untuk Agama Islam. */
export function ProgramArt({ slug, className }: { slug: string; className?: string }) {
  return (
    <div style={categoryStyle(slug === "tahsin" ? "tahsin" : "pai")} className={cx("relative isolate flex items-end justify-center overflow-hidden bg-[var(--cat-soft)]", className)} aria-hidden>
      {slug === "tahsin" ? (
        <div dir="rtl" className="grid h-full w-full max-w-lg grid-cols-3 place-items-center p-4 font-[family-name:var(--font-naskh)] text-5xl leading-[1.5] text-[var(--cat)] sm:p-8 sm:text-7xl sm:leading-[1.5]">
          {LETTERS.map((x, i) => <span key={x} className={i === 0 ? "text-brand" : "opacity-70"}>{x}</span>)}
        </div>
      ) : <>
        <ArchLine className="absolute bottom-0 left-1/2 -z-10 h-[94%] -translate-x-1/2 text-accent" />
        <MosqueSkyline className="relative w-[78%] max-w-md" />
      </>}
    </div>
  );
}

/** Bidang belajar program beserta kelas tempatnya diajarkan: daftar bergaris, tanpa ikon. */
export function ProgramAreas({ slug, className }: { slug: string; className?: string }) {
  return (
    <ul className={cx("divide-y divide-line border-y border-line", className)}>
      {(PROGRAM_AREAS[slug] ?? []).map((a) => (
        <li key={a.title} className="py-3.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4"><h3 className="font-bold">{a.title}</h3><span className="text-sm text-muted">{a.levels}</span></div>
          <p className="mt-0.5 max-w-[62ch] text-muted">{a.body}</p>
        </li>
      ))}
    </ul>
  );
}

/** Satu program di beranda: gambar dan rincian berdampingan, bergantian sisi. */
export function ProgramRow({ p, flip = false }: { p: CurriculumProgram; flip?: boolean }) {
  return (
    <article className="grid gap-x-14 gap-y-7 lg:grid-cols-2">
      <ProgramArt slug={p.slug} className={cx("h-56 rounded-4xl sm:h-72 lg:h-full", flip && "lg:order-last")} />
      <div className="lg:py-4">
        <h3 className="text-2xl font-bold sm:text-4xl">{p.title}</h3>
        <p className="mt-3 max-w-[52ch] text-lg text-ink-2">{PROGRAM_PITCH[p.slug] ?? p.summary}</p>
        <ProgramAreas slug={p.slug} className="mt-6" />
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p className="font-semibold">{p.levels.length} kelas, {sessionsOf(p)} pertemuan</p>
          <Link href={`/program?program=${p.slug}`} className={buttonClass("secondary")}>Lihat kelas {p.title}</Link>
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
      <span className="text-sm font-semibold text-brand">Daftar</span>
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
                <span className="w-5 shrink-0 font-display font-bold tabular-nums text-brand">{s.seq}</span>
                <div><p className="font-semibold">{s.title}</p>{s.summary && <p className="text-[0.9375rem] text-muted">{s.summary}</p>}
                  {topics.length > 0 && <p className="mt-0.5 text-sm text-muted">Topik: {topics.join(", ")}</p>}</div>
              </li>
            );
          })}
        </ol>

        <div className="mt-6 border-t border-line pt-5">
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
          <ProgramAreas slug={p.slug} className="mt-6" />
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
