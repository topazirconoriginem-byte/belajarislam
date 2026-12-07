import Link from "next/link";
import type { ReactNode } from "react";
import { CATEGORIES, categoryStyle, type Category } from "./category";
import { Icon, IconCheck, IconLock, IconPlay, type IconName } from "./icons";
import { ArchLine } from "./motifs";
import { buttonClass, cx, Tag, type BtnVariant } from "./ui";

/*
 * Komponen belajar (board §7). Tidak ada data karangan: semua metadata opsional —
 * prop kosong = tidak tampil.
 */

/** Sampul kelas buatan (tanpa foto): tint kategori + pola + arch + ikon kategori. */
export function CourseCover({ category, label, className }: { category: Category; label?: string; className?: string }) {
  const c = CATEGORIES[category];
  return (
    <div style={categoryStyle(category)} className={cx("relative grid h-28 place-items-center overflow-hidden bg-[var(--cat-soft)]", className)} aria-hidden>
      <div className="khatam absolute inset-0 opacity-70 [mask-image:radial-gradient(closest-side,black,transparent)]" />
      <ArchLine className="absolute -bottom-2 h-28 text-[var(--cat)] opacity-35" />
      <Icon name={c.icon} size={40} className="relative text-[var(--cat)]" />
      {label && <span className="absolute bottom-2 left-3 rounded-md bg-surface/85 px-2 py-0.5 text-[0.7rem] font-semibold text-ink">{label}</span>}
    </div>
  );
}

export type CourseMeta = { icon: IconName; text: ReactNode };

/** Kartu kelas (board §7/§16): sampul, kategori, judul, pengajar, meta, progres opsional, satu aksi. */
export function CourseCard({ href, category, eyebrow, title, subtitle, meta = [], badges, progress, progressLabel, footer, cta, ctaVariant = "secondary", coverLabel }: {
  href: string; category: Category; eyebrow?: string; title: string; subtitle?: ReactNode; meta?: CourseMeta[];
  badges?: ReactNode; progress?: number | null; progressLabel?: string; footer?: ReactNode; cta: string; ctaVariant?: BtnVariant; coverLabel?: string;
}) {
  return (
    <article className="relative flex flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-sm transition-shadow duration-200 hover:shadow-md">
      <CourseCover category={category} label={coverLabel} />
      <div className="flex flex-1 flex-col p-5">
        <Tag>{eyebrow ?? CATEGORIES[category].label}</Tag>
        <h3 className="mt-2 text-lg font-bold leading-snug"><Link href={href} className="after:absolute after:inset-0 focus-visible:outline-none">{title}</Link></h3>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
        {badges && <div className="mt-3 flex flex-wrap gap-1.5">{badges}</div>}
        {meta.length > 0 && (
          <ul className="mt-3 space-y-1.5 text-sm text-ink-2">
            {meta.map((m, i) => <li key={i} className="flex items-center gap-2"><Icon name={m.icon} size={16} className="shrink-0 text-muted" />{m.text}</li>)}
          </ul>
        )}
        {progress != null && (
          <div className="mt-4">
            <div className="mb-1 flex justify-between text-xs"><span className="text-muted">{progressLabel ?? "Progres"}</span><span className="font-semibold tabular-nums">{Math.round(progress)}%</span></div>
            <div className="h-1.5 overflow-hidden rounded-full bg-brand-soft" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100} aria-label={progressLabel ?? "Progres"}>
              <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
            </div>
          </div>
        )}
        <div className="relative z-10 mt-auto flex flex-wrap items-end justify-between gap-3 pt-5">
          {footer && <div className="min-w-0">{footer}</div>}
          <Link href={href} className={buttonClass(ctaVariant, cx("min-h-10 px-4 text-sm", !footer && "w-full"))}>{cta}</Link>
        </div>
      </div>
    </article>
  );
}

export type LessonStatus = "done" | "current" | "todo" | "locked";
export type LessonItem = { key: string; href?: string; title: string; meta?: ReactNode; status: LessonStatus };

const STATUS_LABEL: Record<LessonStatus, string> = { done: "Selesai", current: "Sedang dipelajari", todo: "Belum dimulai", locked: "Terkunci" };

/** Daftar materi/kurikulum dengan status: selesai ✓, sedang berjalan ▶, belum, terkunci 🔒 (board §7). */
export function LessonList({ items }: { items: LessonItem[] }) {
  return (
    <ol className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
      {items.map((it, i) => {
        const body = (
          <>
            <span className={cx("grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold",
              it.status === "done" && "bg-ok-soft text-ok", it.status === "current" && "bg-brand text-brand-ink",
              it.status === "todo" && "bg-brand-soft text-brand", it.status === "locked" && "bg-line text-muted")}>
              {it.status === "done" ? <IconCheck size={16} /> : it.status === "current" ? <IconPlay size={14} /> : it.status === "locked" ? <IconLock size={14} /> : i + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className={cx("block font-medium leading-snug", it.status === "locked" && "text-muted")}>{it.title}</span>
              {it.meta && <span className="block text-xs text-muted">{it.meta}</span>}
            </span>
            <span className="sr-only">{STATUS_LABEL[it.status]}</span>
          </>
        );
        return (
          <li key={it.key} aria-current={it.status === "current" ? "step" : undefined} className={cx(it.status === "current" && "bg-brand-soft/60")}>
            {it.href && it.status !== "locked"
              ? <Link href={it.href} className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-brand-soft/50">{body}</Link>
              : <div className="flex min-h-14 items-center gap-3 px-4 py-2.5">{body}</div>}
          </li>
        );
      })}
    </ol>
  );
}

/** Cincin progres (board §7). Geometri dibulatkan agar aman hydration. Satu sumbu saja — jangan gabungkan Keterlibatan & Penguasaan. */
export function ProgressRing({ value, size = 112, label = "Progres", sublabel }: { value: number | null; size?: number; label?: string; sublabel?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value ?? 0)));
  const r = 42, c = Math.round(2 * Math.PI * r * 100) / 100;
  const dash = Math.round((c * v) / 100 * 100) / 100;
  return (
    <div className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${value == null ? "belum ada data" : `${v}%`}`}>
      <svg width={size} height={size} viewBox="0 0 100 100" className="-rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--brand-soft)" strokeWidth="9" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--accent)" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${dash} ${c}`} className="transition-[stroke-dasharray] duration-700" />
      </svg>
      <span className="absolute text-center leading-tight">
        <span className="block font-display text-2xl font-extrabold tabular-nums">{value == null ? "–" : `${v}%`}</span>
        {sublabel && <span className="block text-[0.65rem] text-muted">{sublabel}</span>}
      </span>
    </div>
  );
}

/** Legenda status belajar (Belum mulai / Sedang berjalan / Selesai). */
export function StatusLegend({ counts }: { counts?: Partial<Record<"todo" | "current" | "done", number>> }) {
  const rows = [["todo", "Belum mulai", "bg-accent"], ["current", "Sedang berjalan", "border-2 border-brand bg-surface"], ["done", "Selesai", "bg-ok-line"]] as const;
  return (
    <ul className="space-y-1.5 text-sm">
      {rows.map(([k, l, dot]) => (
        <li key={k} className="flex items-center gap-2"><span className={cx("h-3 w-3 rounded-full", dot)} aria-hidden />{l}{counts?.[k] != null && <span className="ml-auto font-semibold tabular-nums">{counts[k]}</span>}</li>
      ))}
    </ul>
  );
}
