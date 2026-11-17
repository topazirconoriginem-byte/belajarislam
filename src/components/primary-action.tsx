import Link from "next/link";
import { buttonClass, cx } from "./ui";
import { IconCalendar, IconMushaf } from "./icons";

export type Primary = {
  kind: "live" | "redo" | "submit" | "placement" | "next" | "idle";
  title: string;
  body: string;
  href: string;
  cta: string;
  /** rute API (bukan halaman) — pakai <a> biasa */
  external?: boolean;
};

/** Kartu "Lanjutkan": satu aksi utama per layar untuk peserta. */
export function PrimaryAction({ action }: { action: Primary }) {
  const urgent = action.kind === "live" || action.kind === "redo";
  const Icon = action.kind === "live" || action.kind === "next" ? IconCalendar : IconMushaf;
  return (
    <section className={cx("relative overflow-hidden rounded-3xl border p-5 sm:p-7", urgent ? "border-accent bg-warn-soft" : "border-line bg-brand-soft")} aria-labelledby="primary-title">
      <div className="flex flex-wrap items-center gap-5">
        <span className={cx("grid h-14 w-14 shrink-0 place-items-center rounded-2xl", urgent ? "bg-accent text-white" : "bg-brand text-brand-ink")}><Icon size={28} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Lanjutkan</p>
          <h2 id="primary-title" className="text-xl font-bold sm:text-2xl">{action.title}</h2>
          <p className="mt-1 text-sm text-muted">{action.body}</p>
        </div>
        {action.external
          ? <a href={action.href} className={buttonClass("primary", "w-full sm:w-auto")}>{action.cta}</a>
          : <Link href={action.href} className={buttonClass("primary", "w-full sm:w-auto")}>{action.cta}</Link>}
      </div>
    </section>
  );
}
