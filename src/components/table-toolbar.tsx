"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

export type FilterDef = { key: string; label: string; options: { value: string; label: string }[] };

/** Toolbar tabel: cari (debounce) + filter select + chip filter aktif + reset. Semua via searchParams. */
export function TableToolbar({ filters = [], placeholder = "Cari…" }: { filters?: FilterDef[]; placeholder?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const first = useRef(true);

  const push = (patch: Record<string, string | null>) => {
    const u = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) u.set(k, v);
      else u.delete(k);
    }
    u.delete("page");
    const s = u.toString();
    start(() => router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false }));
  };

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(() => { if ((sp.get("q") ?? "") !== q.trim()) push({ q: q.trim() || null }); }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const active = filters.filter((f) => sp.get(f.key));
  const field = "min-h-10 rounded-xl border border-line bg-surface px-3 text-sm";

  return (
    <div className="space-y-2" aria-busy={pending}>
      <div className="flex flex-wrap items-center gap-2">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder}
               aria-label="Cari" className={`${field} min-w-0 flex-1 sm:max-w-xs`} />
        {filters.map((f) => (
          <select key={f.key} aria-label={f.label} value={sp.get(f.key) ?? ""} onChange={(e) => push({ [f.key]: e.target.value || null })} className={field}>
            <option value="">{f.label}: semua</option>
            {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        ))}
        {(active.length > 0 || sp.get("q")) && (
          <button type="button" onClick={() => { setQ(""); push(Object.fromEntries([["q", null], ...filters.map((f) => [f.key, null])])); }}
                  className="text-sm text-brand underline">Reset</button>
        )}
        {pending && <span className="text-xs text-muted">Memuat…</span>}
      </div>
      {active.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {active.map((f) => (
            <button key={f.key} type="button" onClick={() => push({ [f.key]: null })}
                    className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold">
              {f.label}: {f.options.find((o) => o.value === sp.get(f.key))?.label ?? sp.get(f.key)} <span aria-hidden>×</span>
              <span className="sr-only">hapus filter</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
