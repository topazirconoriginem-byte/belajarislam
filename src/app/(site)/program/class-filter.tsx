"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { cx } from "@/components/ui";

export type FilterGroup = { key: string; label: string; all: string; options: { value: string; label: string }[] };

/** Filter Daftar Kelas. Form GET biasa yang langsung diterapkan saat pilihan berubah; tanpa JS tetap ada tombol. */
export function ClassFilter({ groups, current, onlyOpen, count, total }: {
  groups: FilterGroup[]; current: Record<string, string>; onlyOpen: boolean; count: number; total: number;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const apply = (form: HTMLFormElement) => {
    const u = new URLSearchParams([...new FormData(form)].filter(([, v]) => v) as [string, string][]);
    start(() => router.push(`/program${u.size ? `?${u}` : ""}`, { scroll: false }));
  };
  const dirty = onlyOpen || groups.some((g) => current[g.key]);
  return (
    <form action="/program" role="search" aria-label="Saring kelas" onChange={(e) => apply(e.currentTarget)}
      // key: samakan isi formulir dengan URL saat menekan "Hapus filter" atau tombol kembali
      key={JSON.stringify([current, onlyOpen])}
      className="rounded-3xl border border-line bg-surface p-4 shadow-md sm:p-5">
      {current.peserta && <input type="hidden" name="peserta" value={current.peserta} />}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {groups.map((g) => (
          <label key={g.key} className="block">
            <span className="mb-1 block text-sm font-semibold">{g.label}</span>
            <select name={g.key} defaultValue={current[g.key] ?? ""}
              className={cx("min-h-11 w-full rounded-lg border bg-surface px-2 text-[0.9375rem]", current[g.key] ? "border-brand bg-brand-soft font-semibold" : "border-line")}>
              <option value="">{g.all}</option>
              {g.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-medium">
          <input type="checkbox" name="dibuka" value="1" defaultChecked={onlyOpen} className="h-5 w-5 accent-[var(--brand)]" />
          Hanya yang jadwalnya sudah dibuka
        </label>
        <div className="flex items-center gap-4">
          <p role="status" className={cx("text-sm text-muted transition-opacity", pending && "opacity-50")}>{count === total ? `${total} kelas` : `${count} dari ${total} kelas`}</p>
          {dirty && <button type="button" onClick={() => start(() => router.push(`/program${current.peserta ? `?peserta=${current.peserta}` : ""}`, { scroll: false }))} className="min-h-11 text-sm font-semibold text-brand hover:underline">Hapus filter</button>}
          <noscript><button type="submit" className="min-h-11 font-semibold text-brand">Terapkan</button></noscript>
        </div>
      </div>
    </form>
  );
}
