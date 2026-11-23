import Link from "next/link";
import { cx } from "./ui";

/** Tab berbasis link (?tab=…), aman untuk server component & bisa dibagikan URL-nya. */
export function Tabs({ tabs, active, base, param = "tab" }: {
  tabs: { key: string; label: string; badge?: number | null }[];
  active: string;
  base: string;
  param?: string;
}) {
  return (
    <nav className="-mx-1 flex gap-1 overflow-x-auto border-b border-line" aria-label="Bagian halaman">
      {tabs.map((t) => {
        const on = t.key === active;
        return (
          <Link key={t.key} href={`${base}?${param}=${t.key}`} aria-current={on ? "page" : undefined} scroll={false}
                className={cx("-mb-px inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold",
                  on ? "border-brand text-ink" : "border-transparent text-muted hover:text-ink")}>
            {t.label}
            {!!t.badge && <span className="rounded-full bg-cta px-1.5 text-[0.7rem] font-bold text-cta-ink">{t.badge}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

export const pickTab = <T extends string>(v: string | string[] | undefined, keys: readonly T[], fallback: T): T =>
  (keys as readonly string[]).includes(String(v)) ? (v as T) : fallback;

/** Langkah berurutan (stepper) untuk alur satu-aksi-per-layar. */
export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="flex flex-wrap items-center gap-2 text-sm" aria-label="Langkah">
      {steps.map((s, i) => {
        const state = i < current ? "done" : i === current ? "now" : "todo";
        return (
          <li key={s} className="flex items-center gap-2" aria-current={state === "now" ? "step" : undefined}>
            <span className={cx("grid h-7 w-7 place-items-center rounded-full text-xs font-bold",
              state === "done" && "bg-ok text-white", state === "now" && "bg-brand text-brand-ink", state === "todo" && "border border-line text-muted")}>
              {state === "done" ? "✓" : i + 1}
            </span>
            <span className={cx(state === "todo" && "text-muted", state === "now" && "font-semibold")}>{s}</span>
            {i < steps.length - 1 && <span aria-hidden className="mx-1 h-px w-6 bg-line" />}
          </li>
        );
      })}
    </ol>
  );
}
