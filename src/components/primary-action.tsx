import Link from "next/link";
import type { ReactNode } from "react";
import { buttonClass, cx } from "./ui";
import { IconAward, IconCalendar, IconChart, IconMushaf, IconShield, IconUser, IconWallet } from "./icons";

export type PrimaryKind = "live" | "redo" | "submit" | "placement" | "next" | "idle" | "review" | "approve" | "pay" | "consent" | "setup";

export type Primary = {
  kind: PrimaryKind;
  title: string;
  body: string;
  href: string;
  cta: string;
  /** rute API (bukan halaman) — pakai <a> biasa */
  external?: boolean;
  /** aksi pendamping (tautan sekunder) */
  secondary?: { href: string; label: string };
  /** label kecil di atas judul; default "Langkah berikutnya" */
  eyebrow?: string;
};

const ICONS: Record<PrimaryKind, typeof IconMushaf> = {
  live: IconCalendar, next: IconCalendar, redo: IconMushaf, submit: IconMushaf, placement: IconMushaf, idle: IconAward,
  review: IconMushaf, approve: IconChart, pay: IconWallet, consent: IconShield, setup: IconUser,
};
const URGENT: PrimaryKind[] = ["live", "redo", "pay", "consent"];

function Go({ href, external, className, children }: { href: string; external?: boolean; className: string; children: ReactNode }) {
  return external ? <a href={href} className={className}>{children}</a> : <Link href={href} className={className}>{children}</Link>;
}

/** Kartu aksi utama: SATU hal terpenting yang harus dikerjakan pengguna di layar ini (semua peran). */
export function PrimaryAction({ action }: { action: Primary }) {
  const urgent = URGENT.includes(action.kind);
  const done = action.kind === "idle";
  const Icon = ICONS[action.kind];
  return (
    <section
      className={cx("relative overflow-hidden rounded-3xl p-5 sm:p-7", done ? "border border-line bg-surface shadow-sm" : "bg-deep bg-brand-deep text-deep-ink shadow-md")}
      aria-labelledby="primary-title">
      {!done && <div className="khatam pointer-events-none absolute inset-y-0 right-0 hidden w-2/5 sm:block [mask-image:linear-gradient(to_left,black,transparent)]" aria-hidden />}
      <div className="relative flex flex-wrap items-center gap-4 sm:gap-5">
        <span className={cx("grid h-12 w-12 shrink-0 place-items-center rounded-2xl sm:h-14 sm:w-14", done ? "bg-brand-soft text-brand" : "bg-white/10 text-accent")}><Icon size={26} /></span>
        <div className="min-w-0 flex-1">
          <p className={cx("flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em]", done ? "text-muted" : "text-deep-ink/75")}>
            {urgent ? <span className="h-2 w-2 animate-pulse rounded-full bg-accent" aria-hidden /> : <span className="h-1.5 w-1.5 rotate-45 bg-accent" aria-hidden />}
            {action.eyebrow ?? (urgent ? "Perlu segera" : "Langkah berikutnya")}
          </p>
          <h2 id="primary-title" className="mt-1 text-xl font-extrabold sm:text-2xl">{action.title}</h2>
          <p className={cx("mt-1 text-sm sm:text-base", done ? "text-muted" : "text-deep-ink/80")}>{action.body}</p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          {action.secondary && (
            <Link href={action.secondary.href} className={cx("text-center text-sm font-semibold underline-offset-4 hover:underline sm:order-first sm:mr-2", done ? "text-brand" : "text-deep-ink")}>{action.secondary.label}</Link>
          )}
          <Go href={action.href} external={action.external} className={buttonClass("cta", "w-full sm:w-auto")}>{action.cta} →</Go>
        </div>
      </div>
    </section>
  );
}

export type ActionItem = {
  key: string;
  title: string;
  meta?: ReactNode;
  href: string;
  cta: string;
  tone?: "urgent" | "normal";
  external?: boolean;
};

/** Daftar "Perlu dikerjakan" yang padat — sisa tugas setelah aksi utama. */
export function ActionList({ title = "Perlu dikerjakan", items, empty = "Tidak ada tugas lain. Alhamdulillah!", max = 6, moreHref }: {
  title?: string; items: ActionItem[]; empty?: string; max?: number; moreHref?: string;
}) {
  const shown = items.slice(0, max);
  return (
    <section className="rounded-3xl border border-line bg-surface shadow-sm" aria-label={title}>
      <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
        <h2 className="font-bold">{title}</h2>
        {items.length > 0 && <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-bold tabular-nums">{items.length}</span>}
      </header>
      {shown.length === 0 ? (
        <p className="flex items-center gap-2 px-4 py-5 text-sm text-muted sm:px-5"><span className="grid h-6 w-6 place-items-center rounded-full bg-ok-soft text-ok" aria-hidden>✓</span>{empty}</p>
      ) : (
        <ul className="divide-y divide-line">
          {shown.map((it) => (
            <li key={it.key} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:flex-nowrap sm:px-5">
              <span className={cx("h-2 w-2 shrink-0", it.tone === "urgent" ? "rounded-full bg-danger" : "rotate-45 bg-accent")} aria-hidden />
              <div className="min-w-0 flex-1 basis-40">
                <p className="font-semibold leading-snug sm:truncate">{it.title}</p>
                {it.meta && <p className="line-clamp-2 text-xs text-muted sm:truncate">{it.meta}</p>}
              </div>
              <Go href={it.href} external={it.external} className={buttonClass("secondary", "min-h-10 shrink-0 px-3.5 text-sm max-sm:ml-5")}>{it.cta}</Go>
            </li>
          ))}
        </ul>
      )}
      {moreHref && items.length > max && (
        <Link href={moreHref} className="block border-t border-line px-5 py-2.5 text-sm font-semibold text-brand hover:bg-brand-soft">Lihat semua ({items.length}) →</Link>
      )}
    </section>
  );
}

/** Kerangka dashboard: kolom utama + rail kanan (desktop), bertumpuk di mobile. */
export function DashboardGrid({ main, rail }: { main: ReactNode; rail: ReactNode }) {
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <div className="min-w-0 space-y-5">{main}</div>
      <aside className="space-y-5">{rail}</aside>
    </div>
  );
}

/** Kartu ringkas di rail. */
export function RailCard({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-3xl border border-line bg-surface p-4 shadow-sm sm:p-5">
      <header className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-bold">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}
