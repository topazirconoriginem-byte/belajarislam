import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "./ui";
import { PAGE_SIZES, withParams, type RawSearchParams, type TableParams } from "@/lib/table-params";

export type Column = { key: string; label: string; sortable?: boolean; className?: string };

/** Tabel server-side: header bisa diurutkan (link ?sort=&dir=), sticky header, zebra, paginasi. */
export function DataTable({
  columns, sp, params, total, children, empty = "Tidak ada data yang cocok dengan filter.",
}: {
  columns: Column[];
  sp: RawSearchParams;
  params: TableParams;
  total: number;
  children: ReactNode;
  empty?: ReactNode;
}) {
  return (
    <div className="space-y-3">
      <div className="max-h-[70vh] overflow-auto rounded-2xl border border-line">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="sticky top-0 z-10 bg-brand-soft text-xs uppercase tracking-wide text-muted">
            <tr>
              {columns.map((c) => {
                const active = params.sort === c.key;
                const nextDir = active && params.desc ? "asc" : "desc";
                return (
                  <th key={c.key} scope="col" className={cx("px-3 py-2.5 font-semibold", c.className)}
                      aria-sort={active ? (params.desc ? "descending" : "ascending") : undefined}>
                    {c.sortable ? (
                      <Link href={withParams(sp, { sort: c.key, dir: nextDir, page: null })} className="inline-flex items-center gap-1 hover:text-ink">
                        {c.label}<span aria-hidden className={active ? "text-brand" : "opacity-30"}>{active && !params.desc ? "▲" : "▼"}</span>
                      </Link>
                    ) : c.label}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-line [&>tr:nth-child(even)]:bg-brand-soft/30">
            {total === 0 ? (
              <tr><td colSpan={columns.length} className="px-3 py-8 text-center text-muted">{empty}</td></tr>
            ) : children}
          </tbody>
        </table>
      </div>
      <Pagination sp={sp} params={params} total={total} />
    </div>
  );
}

export const cell = "px-3 py-2.5 align-middle";

export function Pagination({ sp, params, total }: { sp: RawSearchParams; params: TableParams; total: number }) {
  const pages = Math.max(1, Math.ceil(total / params.size));
  const first = total === 0 ? 0 : params.from + 1;
  const last = Math.min(total, params.from + params.size);
  // Nomor halaman ringkas: 1 … p-1 p p+1 … n
  const nums = [...new Set([1, params.page - 1, params.page, params.page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const pill = "inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-line px-2 text-sm";
  return (
    <nav className="flex flex-wrap items-center justify-between gap-2 text-sm" aria-label="Paginasi">
      <span className="text-muted">{first}–{last} dari {total}</span>
      <div className="flex flex-wrap items-center gap-1">
        {params.page > 1 ? <Link className={pill} href={withParams(sp, { page: params.page - 1 })} aria-label="Sebelumnya">‹</Link> : <span className={cx(pill, "opacity-40")}>‹</span>}
        {nums.map((n, i) => (
          <span key={n} className="contents">
            {i > 0 && n - nums[i - 1] > 1 && <span className="px-1 text-muted">…</span>}
            <Link href={withParams(sp, { page: n })} aria-current={n === params.page ? "page" : undefined}
                  className={cx(pill, n === params.page && "border-brand bg-brand text-brand-ink")}>{n}</Link>
          </span>
        ))}
        {params.page < pages ? <Link className={pill} href={withParams(sp, { page: params.page + 1 })} aria-label="Berikutnya">›</Link> : <span className={cx(pill, "opacity-40")}>›</span>}
        <span className="ml-2 text-muted">Per halaman:</span>
        {PAGE_SIZES.map((s) => (
          <Link key={s} href={withParams(sp, { size: s, page: null })} className={cx(pill, s === params.size && "border-brand font-semibold")}>{s}</Link>
        ))}
      </div>
    </nav>
  );
}
