"use client";
import Link from "next/link";
import { useRef, useState, type KeyboardEvent } from "react";
import { levelHref, levelName, points, type CurriculumLevel, type CurriculumProgram, type CurriculumSession } from "@/lib/curriculum";
import { Icon } from "./icons";
import { criteriaText } from "./outcomes";
import { LessonArt, Scene } from "./scenes";
import { cx } from "./ui";

const stageBtn = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/25 px-4 text-[0.9375rem] font-semibold transition-colors hover:bg-white/10";

/** Panah kiri/kanan berpindah tab; fokus ikut pindah (pola tab ARIA). */
function onTabKeys(e: KeyboardEvent<HTMLElement>, i: number, n: number, pick: (i: number) => void) {
  const to = e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i - 1 + n) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : null;
  if (to === null) return;
  e.preventDefault();
  pick(to);
  (e.currentTarget.querySelectorAll('[role="tab"]')[to] as HTMLElement | undefined)?.focus();
}

/**
 * Penjelajah pelajaran: program → kelas → satu pertemuan per slide (docs/SILABUS_Dewasa.md).
 * `single` = satu kelas saja tanpa tab. Kelas yang tidak aktif tetap ada di HTML agar terbaca mesin pencari.
 */
export function LessonExplorer({ programs, single = false }: { programs: CurriculumProgram[]; single?: boolean }) {
  const [p, setP] = useState(0);
  const [l, setL] = useState(0);
  const program = programs[p];
  const level = program.levels[l];
  return (
    <div>
      {!single && (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div role="tablist" aria-label="Program" onKeyDown={(e) => onTabKeys(e, p, programs.length, (i) => { setP(i); setL(0); })}
            className="inline-grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-white/10 p-1 max-sm:grid">
            {programs.map((x, i) => (
              <button key={x.slug} role="tab" aria-selected={i === p} aria-controls="lesson-panel" tabIndex={i === p ? 0 : -1} onClick={() => { setP(i); setL(0); }}
                className={cx("min-h-11 rounded-lg px-4 font-semibold transition-colors", i === p ? "bg-cta text-cta-ink" : "text-deep-ink/80 hover:bg-white/10")}>{x.title}</button>
            ))}
          </div>
          <div role="tablist" aria-label="Kelas" onKeyDown={(e) => onTabKeys(e, l, program.levels.length, setL)}
            className="-mx-4 mt-5 flex overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
            {program.levels.map((x, i) => (
              <button key={x.id} role="tab" aria-selected={i === l} aria-controls="lesson-panel" tabIndex={i === l ? 0 : -1}
                onClick={(e) => { setL(i); e.currentTarget.scrollIntoView({ block: "nearest", inline: "center" }); }}
                className={cx("min-h-12 shrink-0 whitespace-nowrap border-b-2 px-4 text-[0.9375rem] font-semibold transition-colors lg:flex-1",
                  i === l ? "border-accent text-deep-ink" : i < l ? "border-accent/40 text-deep-ink/70 hover:text-deep-ink" : "border-white/20 text-deep-ink/70 hover:text-deep-ink")}>
                {levelName(x.title)}
              </button>
            ))}
          </div>
        </div>
      )}
      <div id="lesson-panel" role={single ? undefined : "tabpanel"} aria-label={single ? undefined : `${program.title}, ${levelName(level.title)}`}>
        <Track key={level.id} program={program} level={level} next={program.levels[l + 1]} single={single} onNext={() => setL(l + 1)} />
      </div>
      {!single && (
        <div hidden>
          {programs.flatMap((x) => x.levels.filter((y) => y.id !== level.id).map((y) => (
            <section key={y.id}>
              <h3>{y.title}</h3>
              <ol>{y.sessions.map((s) => <li key={s.seq}>{s.title}. {s.summary} {points(s.objectives).join(". ")}</li>)}</ol>
            </section>
          )))}
        </div>
      )}
    </div>
  );
}

function Track({ program, level, next, single, onNext }: { program: CurriculumProgram; level: CurriculumLevel; next?: CurriculumLevel; single: boolean; onNext: () => void }) {
  const list = useRef<HTMLOListElement>(null);
  const [at, setAt] = useState(0);
  const total = level.sessions.length + 1;
  const go = (i: number) => {
    const el = list.current;
    const item = el?.children[Math.max(0, Math.min(total - 1, i))] as HTMLElement | undefined;
    if (!el || !item) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: item.offsetLeft - (el.children[0] as HTMLElement).offsetLeft, behavior: calm ? "auto" : "smooth" });
  };
  const onScroll = () => {
    const el = list.current;
    if (!el || el.children.length < 2) return;
    const step = (el.children[1] as HTMLElement).offsetLeft - (el.children[0] as HTMLElement).offsetLeft;
    // Ujung kanan: slide terakhir bisa berhenti sebelum sejajar kiri
    const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
    setAt(end ? total - 1 : Math.round(el.scrollLeft / step));
  };
  const slide = "flex min-h-80 w-[86%] shrink-0 snap-start flex-col overflow-hidden rounded-4xl border transition-[background-color,border-color,opacity] duration-300 sm:w-[78%] md:min-h-[26rem] lg:w-[72%]";
  const look = (i: number) => (i === at ? "border-white/20 bg-white/10 group-focus-visible:ring-2 group-focus-visible:ring-accent group-focus-visible:ring-inset" : "border-white/10 bg-white/5 opacity-60");

  return (
    <div>
      {!single && (
        <div className="mx-auto mt-6 flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 sm:px-6 lg:px-8">
          <p className="text-deep-ink/80">{level.learner && <>Cocok bila kamu <b className="font-semibold text-deep-ink">{level.learner.charAt(0).toLowerCase() + level.learner.slice(1)}</b>. </>}{level.session_count} pertemuan.</p>
          <Link href={levelHref(program.slug, level.title)} className="inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline">Jadwal & harga {levelName(level.title)}</Link>
        </div>
      )}
      <ol ref={list} onScroll={onScroll} tabIndex={0} aria-label={`Pertemuan ${levelName(level.title)}, geser untuk melihat berikutnya`}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === "ArrowRight") { e.preventDefault(); go(at + 1); }
          if (e.key === "ArrowLeft") { e.preventDefault(); go(at - 1); }
        }}
        className="group mt-5 flex !outline-none snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-4 px-4 [scrollbar-width:none] sm:scroll-px-6 sm:px-6 lg:scroll-px-[max(2rem,calc((100vw-80rem)/2+2rem))] lg:px-[max(2rem,calc((100vw-80rem)/2+2rem))]">
        {level.sessions.map((s, i) => <li key={s.seq} className={cx(slide, look(i))}><SessionSlide program={program.slug} s={s} total={level.sessions.length} hint={level.focus} /></li>)}
        <li className={cx(slide, look(total - 1), "relative p-6 sm:p-8")}>
          <Scene name="award" className="mb-4 h-24 self-start md:absolute md:bottom-8 md:right-8 md:mb-0 md:h-44" />
          <h3 className="text-2xl font-bold sm:text-3xl">Setelah {levelName(level.title)}, kamu bisa…</h3>
          <ul className="mt-4 space-y-4">
            {level.outcomes.map((o) => (
              <li key={o.key} className="max-w-[62ch]">
                <p className="text-lg leading-relaxed">{o.outcome}</p>
                <p className="mt-1 text-sm text-deep-ink/75">Lulus bila: {criteriaText(o).toLowerCase()}.</p>
              </li>
            ))}
          </ul>
          <div className="mt-auto flex flex-wrap gap-2 pt-6">
            {!single && next && <button type="button" onClick={onNext} className={stageBtn}>Lanjut ke {levelName(next.title)} <span aria-hidden>→</span></button>}
            {!single && <Link href={levelHref(program.slug, level.title)} className={stageBtn}>Jadwal & harga</Link>}
            {single && <a href="#jadwal" className={stageBtn}>Pilih jadwal</a>}
          </div>
        </li>
      </ol>
      <div className="mx-auto mt-5 flex max-w-7xl items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button type="button" onClick={() => go(at - 1)} disabled={at === 0} aria-label="Pertemuan sebelumnya" className={cx(stageBtn, "!px-0 w-11 disabled:opacity-35")}><Icon name="chevronLeft" size={20} /></button>
        <button type="button" onClick={() => go(at + 1)} disabled={at === total - 1} aria-label="Pertemuan berikutnya" className={cx(stageBtn, "!px-0 w-11 disabled:opacity-35")}><Icon name="chevronRight" size={20} /></button>
        <div className="flex min-w-0 flex-1 items-center sm:max-w-sm" aria-hidden>
          {Array.from({ length: total }, (_, i) => <span key={i} className={cx("mx-0.5 h-1 flex-1 rounded-full transition-colors duration-300", i <= at ? "bg-accent" : "bg-white/20")} />)}
        </div>
        <p className="text-sm tabular-nums text-deep-ink/80" aria-live="polite">{at < level.sessions.length ? `Pertemuan ${at + 1} dari ${level.sessions.length}` : "Hasil belajar"}</p>
      </div>
    </div>
  );
}

function SessionSlide({ program, s, total, hint }: { program: string; s: CurriculumSession; total: number; hint: string | null }) {
  const list = points(s.objectives);
  const topics = s.topics.filter((t) => t.toLowerCase() !== s.title.toLowerCase());
  return (
    <div className="flex flex-1 flex-col-reverse justify-end md:grid md:grid-cols-[1.1fr_1fr]">
      <div className="flex flex-col p-6 sm:p-8">
        <p className="text-sm text-deep-ink/75">Pertemuan {s.seq} dari {total}</p>
        <h3 className="mt-1 text-2xl font-bold sm:text-3xl">{s.title}</h3>
        {s.summary && <p className="mt-3 text-lg leading-relaxed text-deep-ink/90">{s.summary}</p>}
        {list.length > 0 && <>
          <h4 className="mt-5 font-semibold">Yang kamu latih</h4>
          <ul className="mt-2 space-y-1.5">{list.map((x) => <li key={x} className="flex gap-2.5"><Icon name="check" size={18} className="mt-0.5 shrink-0 text-accent" />{x}</li>)}</ul>
        </>}
        {topics.length > 0 && <ul aria-label="Topik" className="mt-auto flex flex-wrap gap-2 pt-6">{topics.map((t) => <li key={t} className="rounded-full border border-white/20 px-3 py-1 text-sm">{t}</li>)}</ul>}
      </div>
      <LessonArt program={program} title={s.title} hint={hint} className="h-48 md:h-auto" />
    </div>
  );
}
