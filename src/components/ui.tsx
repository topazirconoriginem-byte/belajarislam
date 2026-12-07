import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { IconAlert, IconCheckCircle, IconInfo, IconOffline, IconUsers, Khatam } from "./icons";
import { QuranRehal } from "./illustrations";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Card({ className, children, ...p }: ComponentProps<"section">) {
  return (
    <section className={cx("rounded-3xl border border-line bg-surface p-4 shadow-sm sm:p-6", className)} {...p}>
      {children}
    </section>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[1.625rem] font-extrabold leading-tight sm:text-[2rem]">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-sm text-muted sm:text-base">{subtitle}</p>}
      </div>
      {action && <div className="w-full sm:w-auto [&>*]:flex-wrap">{action}</div>}
    </header>
  );
}

/*
 * Hierarki tombol (§15): `cta` = Primary (biru, SATU per layar), `secondary` = garis navy,
 * `link` = tersier (teks saja). `primary` = aksi solid navy untuk formulir/aksi pendamping
 * yang tetap perlu bobot tanpa menyaingi `cta`. Radius 8px, target sentuh ≥44px.
 */
const btn = {
  cta: "bg-cta text-cta-ink shadow-sm hover:bg-cta-hover",
  primary: "bg-ink text-bg hover:bg-ink-2",
  secondary: "border border-ink/20 bg-surface text-ink hover:border-ink/40 hover:bg-brand-soft/50",
  danger: "bg-danger text-white hover:opacity-90",
  ghost: "text-ink hover:bg-brand-soft",
  link: "!min-h-0 !px-0 text-brand underline-offset-4 hover:underline",
};
export type BtnVariant = keyof typeof btn;
export const buttonClass = (v: BtnVariant = "primary", extra?: string) =>
  cx("inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 text-[0.9375rem] font-semibold transition-colors duration-200 disabled:pointer-events-none disabled:opacity-50", btn[v], extra);

export function Button({ variant = "primary", className, ...p }: ComponentProps<"button"> & { variant?: BtnVariant }) {
  return <button className={buttonClass(variant, className)} {...p} />;
}
export function LinkButton({ variant = "primary", className, ...p }: ComponentProps<typeof Link> & { variant?: BtnVariant }) {
  return <Link className={buttonClass(variant, className)} {...p} />;
}

const tones = {
  neutral: "bg-brand-soft text-ink",
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
  /** label tegas (mis. "Baru") */
  brand: "bg-brand text-brand-ink",
  /** label emas lembut (mis. "Populer", "Pilihan") — teks tetap navy agar AA */
  gold: "bg-accent-soft text-ink ring-1 ring-inset ring-accent/40",
};
export function Badge({ tone = "neutral", children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return <span className={cx("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", tones[tone])}>{children}</span>;
}

/** Tag kategori (TAHSIN, PAI, …) — huruf kapital kecil, tanpa latar berat. */
export function Tag({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center gap-1.5 text-[0.7rem] font-bold uppercase tracking-[0.08em] text-brand", className)}><span className="h-1.5 w-1.5 rotate-45 bg-accent" aria-hidden />{children}</span>;
}

export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: ReactNode; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {error ? <span className="flex items-center gap-1.5 text-xs font-medium text-danger"><IconAlert size={14} />{error}</span>
        : hint && <span className="block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "block w-full min-h-11 rounded-lg border border-ink/15 bg-surface px-3 text-base text-ink transition-colors placeholder:text-muted hover:border-ink/30 focus:border-brand aria-[invalid=true]:border-danger-line aria-[invalid=true]:bg-danger-soft/40";

const NOTICE_ICON = { neutral: IconInfo, info: IconInfo, ok: IconCheckCircle, warn: IconAlert, danger: IconAlert, brand: IconInfo, gold: IconInfo };
/** Pesan inline/umpan balik (§11): ikon + teks, warna tidak jadi satu-satunya penanda. */
export function Notice({ tone = "neutral", children }: { tone?: keyof typeof tones; children: ReactNode }) {
  const I = NOTICE_ICON[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cx("flex gap-2.5 rounded-lg px-4 py-3 text-sm", tones[tone])}>
      <I size={18} className="mt-px shrink-0" /><div className="min-w-0">{children}</div>
    </div>
  );
}

/* —— Kontrol formulir (§6): input native bergaya token — bekerja tanpa JS, aksesibel bawaan. —— */
type CheckProps = Omit<ComponentProps<"input">, "type"> & { label: ReactNode; hint?: ReactNode };
/** Saklar on/off (role=switch). */
export function Switch({ label, hint, className, ...p }: CheckProps) {
  return (
    <label className={cx("inline-flex min-h-11 cursor-pointer items-center gap-3", className)}>
      <input type="checkbox" role="switch" className="peer sr-only" {...p} />
      <span aria-hidden className="relative h-6 w-11 shrink-0 rounded-full bg-ink/25 transition-colors duration-200 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform after:duration-200 peer-checked:bg-brand peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand peer-disabled:opacity-50" />
      <span className="text-sm"><span className="font-medium">{label}</span>{hint && <span className="block text-xs text-muted">{hint}</span>}</span>
    </label>
  );
}
export function Checkbox({ label, hint, className, ...p }: CheckProps) {
  return (
    <label className={cx("flex min-h-11 cursor-pointer items-start gap-3 py-2.5", className)}>
      <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-brand" {...p} />
      <span className="text-sm"><span className="font-medium">{label}</span>{hint && <span className="block text-xs text-muted">{hint}</span>}</span>
    </label>
  );
}
export function Radio({ label, hint, className, ...p }: CheckProps) {
  return (
    <label className={cx("flex min-h-11 cursor-pointer items-start gap-3 py-2.5", className)}>
      <input type="radio" className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-brand" {...p} />
      <span className="text-sm"><span className="font-medium">{label}</span>{hint && <span className="block text-xs text-muted">{hint}</span>}</span>
    </label>
  );
}

/** Avatar (§6): foto, inisial, atau ikon grup. */
export function Avatar({ name, src, size = 40, group = false, className }: { name?: string; src?: string | null; size?: number; group?: boolean; className?: string }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.42) };
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={name ? `Foto ${name}` : ""} width={size} height={size} className={cx("shrink-0 rounded-full object-cover", className)} style={style} />;
  }
  const initial = (name ?? "").replace(/^(Ustadzah|Ustadz|Ust\.)\s+/i, "").charAt(0).toUpperCase();
  return (
    <span aria-hidden className={cx("grid shrink-0 place-items-center rounded-full font-display font-bold", group ? "bg-brand-soft-2 text-brand" : "bg-brand-soft text-brand", className)} style={style}>
      {group || !initial ? <IconUsers size={Math.round(size * 0.5)} /> : initial}
    </span>
  );
}

/**
 * Keadaan kosong (§27): judul yang manusiawi + arahan + satu aksi. `children` tetap didukung
 * sebagai isi bebas untuk pemakaian lama.
 */
export function Empty({ title, children, action }: { title?: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-surface/60 px-6 py-10 text-center">
      <QuranRehal className="mb-4 h-20 w-auto" />
      {title && <p className="font-display text-lg font-bold text-ink">{title}</p>}
      {children && <div className={cx("max-w-sm text-muted", title && "mt-1")}>{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Keadaan galat ramah (§28) — jangan tampilkan pesan teknis ke pengguna. */
export function ErrorState({ title = "Sepertinya ada kendala.", children = "Halaman ini belum dapat dimuat. Coba lagi beberapa saat.", action }: {
  title?: string; children?: ReactNode; action?: ReactNode;
}) {
  return (
    <div role="alert" className="flex flex-col items-center rounded-2xl border border-line bg-surface px-6 py-12 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-accent-soft text-accent"><Khatam size={30} /></span>
      <p className="mt-4 font-display text-xl font-bold">{title}</p>
      <div className="mt-1 max-w-sm text-muted">{children}</div>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

/** Keadaan berhasil (§11). */
export function SuccessState({ title = "Berhasil.", children, action }: { title?: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div role="status" className="flex flex-col items-center rounded-2xl border border-line bg-surface px-6 py-12 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-ok-soft text-ok"><IconCheckCircle size={30} /></span>
      <p className="mt-4 font-display text-xl font-bold">{title}</p>
      {children && <div className="mt-1 max-w-sm text-muted">{children}</div>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

/** Keadaan luring (§11). */
export function OfflineState({ action }: { action?: ReactNode }) {
  return (
    <div role="status" className="flex flex-col items-center rounded-2xl border border-line bg-surface px-6 py-12 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-brand-soft text-brand"><IconOffline size={28} /></span>
      <p className="mt-4 font-display text-xl font-bold">Tidak ada koneksi internet.</p>
      <div className="mt-1 max-w-sm text-muted">Periksa jaringanmu, lalu coba lagi. Rekaman yang sedang diunggah akan dilanjutkan.</div>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

/** Indikator memuat: bintang delapan berputar pelan (diam bila reduced-motion). */
export function Spinner({ size = 24, label = "Memuat", className }: { size?: number; label?: string; className?: string }) {
  return (
    <span role="status" aria-label={label} className={cx("inline-flex text-brand", className)}>
      <Khatam size={size} className="motion-safe:animate-[spin_2.4s_linear_infinite]" />
    </span>
  );
}

/** Placeholder skeleton (§29). */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("skeleton", className)} aria-hidden />;
}

/** Kartu KPI ringkas (§22) — angka besar, label pendek. */
export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 shadow-sm">
      <div className="text-sm font-medium text-muted">{label}</div>
      <div className="mt-1 font-display text-[1.75rem] font-extrabold leading-tight tabular-nums">{value}</div>
      {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
    </div>
  );
}

export function Meter({ value, label }: { value: number | null; label: string }) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span>{label}</span>
        <span className="font-semibold tabular-nums">{value == null ? "–" : `${Math.round(v)}%`}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-brand-soft" role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${v}%` }} />
      </div>
    </div>
  );
}

export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead className="border-b border-line bg-bg text-xs font-semibold text-muted">
          <tr>{head.map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}
export const td = "px-3 py-2 align-top";
