/** Parameter tabel server-side dari searchParams: page/size/q/sort/dir + filter whitelist. */
export type RawSearchParams = Record<string, string | string[] | undefined>;

export const PAGE_SIZES = [20, 50] as const;

export type TableParams = {
  page: number;
  size: number;
  q: string;
  sort: string;
  desc: boolean;
  filters: Record<string, string>;
  /** offset untuk .range()/RPC */
  from: number;
  /** batas akhir inklusif untuk .range() */
  to: number;
};

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function parseTableParams(
  sp: RawSearchParams,
  opts: { sortable: readonly string[]; defaultSort: string; defaultDesc?: boolean; filters?: Record<string, readonly string[]> },
): TableParams {
  const size = PAGE_SIZES.includes(Number(one(sp.size)) as 20 | 50) ? Number(one(sp.size)) : PAGE_SIZES[0];
  const page = Math.max(1, Math.floor(Number(one(sp.page)) || 1));
  const sortRaw = one(sp.sort);
  const sort = opts.sortable.includes(sortRaw) ? sortRaw : opts.defaultSort;
  const dirRaw = one(sp.dir);
  const desc = dirRaw ? dirRaw === "desc" : opts.defaultDesc ?? true;
  const filters: Record<string, string> = {};
  for (const [key, allowed] of Object.entries(opts.filters ?? {})) {
    const v = one(sp[key]);
    if (v && allowed.includes(v)) filters[key] = v;
  }
  const from = (page - 1) * size;
  return { page, size, q: one(sp.q).trim().slice(0, 80), sort, desc, filters, from, to: from + size - 1 };
}

/** Bersihkan kata kunci untuk filter PostgREST `.or()/.ilike()`. */
export const safeLike = (q: string) => q.replace(/[%,()*\\]/g, "");

/** Buat query string baru dari parameter sekarang + perubahan (null = hapus). */
export function withParams(sp: RawSearchParams, patch: Record<string, string | number | null>) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    const s = one(v);
    if (s) u.set(k, s);
  }
  for (const [k, v] of Object.entries(patch)) {
    if (v === null || v === "") u.delete(k);
    else u.set(k, String(v));
  }
  const s = u.toString();
  return s ? `?${s}` : "?";
}
