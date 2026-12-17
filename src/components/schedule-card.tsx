import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { FAMILY_ENABLED } from "@/lib/features";
import { fmtDate, groupLabel, idr, segmentLabel, WEEKDAYS } from "@/lib/format";
import { Icon } from "./icons";

export type Slot = { weekday: number; time: string; minutes?: number };
export type ScheduleRow = {
  id: string; title: string; level_id: string; segment: string; learning_group: string | null; schedule: Slot[] | null; starts_on: string | null; session_count: number | null;
  teacher_profiles: { display_name: string } | null; products: { price_idr: number } | null;
};
export const SCHEDULE_SELECT = "id, title, level_id, segment, learning_group, schedule, starts_on, session_count, teacher_profiles(display_name), products:price_product_id(price_idr)";

export const WAKTU = { pagi: "Pagi", siang: "Siang", malam: "Malam", akhir_pekan: "Akhir pekan" } as const;
export const KELOMPOK = { ikhwan: "Laki-laki", akhwat: "Perempuan" } as const;
const inTime = (slots: Slot[], w: string) => slots.some((s) => {
  if (w === "akhir_pekan") return s.weekday === 0 || s.weekday === 6;
  const h = Number(s.time.slice(0, 2));
  return (h < 11 ? "pagi" : h < 17 ? "siang" : "malam") === w;
});
/** Saring jadwal menurut waktu belajar dan kelompok; nilai kosong = semua. */
export const matchSchedule = (c: ScheduleRow, waktu: string, kelompok: string) =>
  (!waktu || inTime(c.schedule ?? [], waktu)) && (!kelompok || !c.learning_group || c.learning_group === kelompok);

export const scheduleText = (s: Slot[] | null) => (s ?? []).map((x) => `${WEEKDAYS[x.weekday]} ${x.time} WIB`).join(", ");

/** Satu jadwal kelas kelompok yang dibuka: kapan, dengan siapa, sisa kursi, harga. */
export async function ScheduleCard({ c, peserta = "", kelas }: { c: ScheduleRow; peserta?: string; /** nama program & kelas, bila kartu berdiri di luar halaman kelasnya */ kelas?: string }) {
  const { data } = await (await createClient()).rpc("class_seats_left", { p_class: c.id });
  const left = (data as number | null) ?? 0;
  return (
    <article className="relative flex flex-col rounded-3xl border border-line bg-surface p-5 transition-shadow duration-200 hover:shadow-md">
      {kelas && <p className="mb-1 font-semibold text-brand">{kelas}</p>}
      <p className="text-sm text-muted">{groupLabel(c.learning_group)}{FAMILY_ENABLED && ` · ${segmentLabel(c.segment)}`}</p>
      <h3 className="mt-1 text-lg font-bold"><Link href={`/kelas/${c.id}${peserta ? `?peserta=${peserta}` : ""}`} className="after:absolute after:inset-0">{scheduleText(c.schedule) || c.title}</Link></h3>
      <ul className="mt-2 space-y-1.5 text-sm text-ink-2">
        {c.starts_on && <li className="flex items-center gap-2"><Icon name="calendar" size={16} className="shrink-0 text-muted" />Mulai {fmtDate(c.starts_on)}</li>}
        {c.teacher_profiles && <li className="flex items-center gap-2"><Icon name="user" size={16} className="shrink-0 text-muted" />{c.teacher_profiles.display_name}</li>}
      </ul>
      <div className="mt-auto flex items-end justify-between gap-3 pt-5">
        <span className="font-display text-lg font-extrabold tabular-nums">{idr(c.products?.price_idr ?? 0)}</span>
        <span className={left > 0 && left <= 2 ? "text-sm font-semibold text-danger" : "text-sm text-muted"}>{left > 0 ? `Sisa ${left} kursi` : "Penuh, daftar tunggu"}</span>
      </div>
    </article>
  );
}
