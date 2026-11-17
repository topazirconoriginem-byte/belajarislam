import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Field, inputClass, PageHeader } from "@/components/ui";
import { WEEKDAYS } from "@/lib/format";
import { addAvailability, addTimeOff, removeAvailability } from "../actions";

/** FR-BKG-01 / FR-TCH-02: slot berulang mingguan, cuti/pengecualian. */
export default async function KetersediaanPage() {
  const v = await requireRole("teacher");
  const sb = await createClient();
  const [{ data: slots }, { data: off }] = await Promise.all([
    sb.from("teacher_availability").select("id, weekday, start_time, end_time").eq("teacher_id", v.userId).order("weekday").order("start_time"),
    sb.from("teacher_time_off").select("id, period, reason").eq("teacher_id", v.userId).order("created_at", { ascending: false }).limit(10),
  ]);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Ketersediaan" subtitle={`Zona waktu: ${v.profile.timezone}. Sesi kelompok & privat tidak dapat bertumpuk.`} />
      <Card>
        <ul className="divide-y divide-line">
          {slots?.map((s) => (
            <li key={s.id} className="flex items-center justify-between py-2 text-sm">
              <span>{WEEKDAYS[s.weekday]} {s.start_time.slice(0, 5)}–{s.end_time.slice(0, 5)}</span>
              <form action={removeAvailability}><input type="hidden" name="id" value={s.id} /><button className="text-danger">Hapus</button></form>
            </li>
          ))}
        </ul>
        <ActionForm action={addAvailability} className="mt-3 grid grid-cols-3 gap-2">
          <select name="weekday" className={inputClass} aria-label="Hari">{WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
          <input name="start_time" type="time" required className={inputClass} aria-label="Mulai" />
          <input name="end_time" type="time" required className={inputClass} aria-label="Selesai" />
          <div className="col-span-3"><SubmitButton variant="secondary">Tambah slot</SubmitButton></div>
        </ActionForm>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">Cuti / pengecualian</h2>
        <ul className="mb-3 text-sm text-muted">{off?.map((o) => <li key={o.id}>{String(o.period)} {o.reason && `· ${o.reason}`}</li>)}</ul>
        <ActionForm action={addTimeOff} className="grid gap-2 sm:grid-cols-2">
          <Field label="Dari"><input name="from" type="datetime-local" required className={inputClass} /></Field>
          <Field label="Sampai"><input name="to" type="datetime-local" required className={inputClass} /></Field>
          <input name="reason" placeholder="Alasan (opsional)" className={`${inputClass} sm:col-span-2`} />
          <div><SubmitButton variant="secondary">Catat cuti</SubmitButton></div>
        </ActionForm>
      </Card>
    </div>
  );
}
