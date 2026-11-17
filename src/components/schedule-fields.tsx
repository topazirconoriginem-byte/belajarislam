"use client";
import { useState } from "react";
import { WEEKDAYS } from "@/lib/format";
import { inputClass } from "./ui";

type Slot = { weekday: number; time: string; minutes: number };

/** Jadwal mingguan dinamis: tambah/hapus slot. Durasi dari kebijakan `group_class.session_minutes`. */
export function ScheduleFields({ initial, minutes, disabled }: { initial?: Slot[]; minutes: number[]; disabled?: boolean }) {
  const def = minutes.includes(90) ? 90 : minutes[0] ?? 60;
  const [slots, setSlots] = useState<(Slot & { k: number })[]>(
    (initial?.length ? initial : [{ weekday: 2, time: "19:30", minutes: def }, { weekday: 4, time: "19:30", minutes: def }]).map((s, k) => ({ ...s, k })),
  );
  const [seq, setSeq] = useState(slots.length);
  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="text-sm font-medium">Jadwal mingguan (WIB)</legend>
      {slots.map((s) => (
        <div key={s.k} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2">
          <select name="weekday" aria-label="Hari" className={inputClass} defaultValue={s.weekday}>{WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
          <input name="time" type="time" aria-label="Jam" defaultValue={s.time} required className={inputClass} />
          <select name="minutes" aria-label="Durasi" className={inputClass} defaultValue={minutes.includes(s.minutes) ? s.minutes : def}>{minutes.map((m) => <option key={m} value={m}>{m} menit</option>)}</select>
          <button type="button" onClick={() => setSlots((x) => x.filter((y) => y.k !== s.k))} disabled={slots.length <= 1}
                  className="rounded-xl border border-line px-3 text-sm disabled:opacity-30" aria-label="Hapus slot">✕</button>
        </div>
      ))}
      <button type="button" onClick={() => { setSlots((x) => [...x, { weekday: 6, time: "08:00", minutes: def, k: seq }]); setSeq(seq + 1); }}
              className="text-sm font-semibold text-brand underline">+ Tambah slot</button>
    </fieldset>
  );
}
