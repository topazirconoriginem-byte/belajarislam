import Link from "next/link";
import { WEEKDAYS } from "@/lib/format";
import { cx } from "./ui";

/** Kelompokkan waktu kosong per tanggal menurut zona waktu peserta ("YYYY-MM-DD" → daftar ISO). */
export function groupSlots(starts: string[], tz: string): Map<string, string[]> {
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
  const by = new Map<string, string[]>();
  for (const iso of starts) {
    const k = fmt.format(new Date(iso));
    by.set(k, [...(by.get(k) ?? []), iso]);
  }
  return by;
}

/** Pilih hari lalu jam, seluruhnya berbasis tautan. */
export function SlotPicker({ byDay, day, tz, dayHref, slotHref }: {
  byDay: Map<string, string[]>; day: string; tz: string; dayHref: (day: string) => string; slotHref: (iso: string) => string;
}) {
  const time = new Intl.DateTimeFormat("id-ID", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
  return (
    <>
      <nav className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Pilih hari">
        {[...byDay.keys()].map((d) => {
          const [y, mo, dd] = d.split("-").map(Number);
          const wd = new Date(Date.UTC(y, mo - 1, dd)).getUTCDay();
          return (
            <Link key={d} href={dayHref(d)} scroll={false} aria-current={d === day ? "date" : undefined}
              className={cx("flex min-w-16 flex-col items-center rounded-2xl border px-3 py-2 text-sm", d === day ? "border-brand bg-brand text-brand-ink" : "border-line hover:border-brand")}>
              <span className="text-xs">{WEEKDAYS[wd].slice(0, 3)}</span><b className="text-lg">{dd}</b><span className="text-[0.7rem] opacity-80">{byDay.get(d)!.length} jam</span>
            </Link>
          );
        })}
      </nav>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {(byDay.get(day) ?? []).map((iso) => <Link key={iso} href={slotHref(iso)} className="flex min-h-11 items-center justify-center rounded-xl border border-line font-semibold tabular-nums hover:border-brand hover:bg-brand-soft">{time.format(new Date(iso))}</Link>)}
      </div>
    </>
  );
}
