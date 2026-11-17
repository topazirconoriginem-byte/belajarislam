import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, Field, inputClass, PageHeader, Table, td } from "@/components/ui";
import { label, WEEKDAYS } from "@/lib/format";
import { addHoliday, createClass } from "../actions";

export default async function AdminKelas() {
  await requireRole("admin");
  const sb = await createClient();
  const [{ data: classes }, { data: levels }, { data: teachers }] = await Promise.all([
    sb.from("classes").select("id, code, title, format, segment, learning_group, status, capacity, min_quota, quota_deadline, levels(number), teacher_profiles(display_name)").order("created_at", { ascending: false }).limit(100),
    sb.from("levels").select("id, number, title").order("number"),
    sb.from("teacher_profiles").select("user_id, display_name").eq("status", "active"),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="Kelas" />
      <Table head={["Kode", "Kelas", "Format", "Segmen", "Pengajar", "Status"]}>
        {classes?.map((c) => (
          <tr key={c.id}>
            <td className={td}><Link href={`/admin/kelas/${c.id}`} className="font-mono text-brand underline">{c.code}</Link></td>
            <td className={td}>{c.title} <span className="text-muted">L{(c.levels as unknown as { number: number }).number}</span></td>
            <td className={td}>{c.format === "group" ? `Kelompok ${c.capacity}` : "Privat"}</td>
            <td className={td}>{c.segment === "minor" ? "Remaja" : "Dewasa"} · {c.learning_group}</td>
            <td className={td}>{(c.teacher_profiles as unknown as { display_name: string }).display_name}</td>
            <td className={td}><Badge tone={c.status === "not_met" ? "danger" : c.status === "open" ? "warn" : "neutral"}>{label(c.status)}</Badge></td>
          </tr>
        ))}
      </Table>
      <Card>
        <h2 className="mb-3 font-semibold">Buat kelas kelompok</h2>
        <ActionForm action={createClass} className="grid gap-3 sm:grid-cols-2">
          <Field label="Judul"><input name="title" required className={inputClass} placeholder="Tahsin L1 — Malam Ikhwan A" /></Field>
          <Field label="Level"><select name="level_id" required className={inputClass}>{levels?.map((l) => <option key={l.id} value={l.id}>Level {l.number} — {l.title}</option>)}</select></Field>
          <Field label="Pengajar" hint="Aturan sesama jenis & safeguarding ditegakkan otomatis"><select name="teacher_id" required className={inputClass}>{teachers?.map((t) => <option key={t.user_id} value={t.user_id}>{t.display_name}</option>)}</select></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Segmen"><select name="segment" className={inputClass}><option value="adult">Dewasa</option><option value="minor">Remaja</option></select></Field>
            <Field label="Kelompok"><select name="learning_group" className={inputClass}><option value="ikhwan">Ikhwan</option><option value="akhwat">Akhwat</option></select></Field>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Kapasitas"><input name="capacity" type="number" min={1} max={10} defaultValue={8} className={inputClass} /></Field>
            <Field label="Kuota min"><input name="min_quota" type="number" min={1} max={10} defaultValue={5} className={inputClass} /></Field>
            <Field label="Harga (Rp)"><input name="price_idr" type="number" min={0} step={1000} required className={inputClass} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Mulai"><input name="starts_on" type="date" required className={inputClass} /></Field>
            <Field label="Selesai"><input name="ends_on" type="date" required className={inputClass} /></Field>
          </div>
          <fieldset className="space-y-2 sm:col-span-2">
            <legend className="text-sm font-medium">Jadwal mingguan (WIB)</legend>
            {[0, 1].map((i) => (
              <div key={i} className="grid grid-cols-3 gap-2">
                <select name="weekday" className={inputClass} defaultValue={i === 0 ? 2 : 4}>{WEEKDAYS.map((d, k) => <option key={d} value={k}>{d}</option>)}</select>
                <input name="time" type="time" defaultValue="19:30" className={inputClass} />
                <select name="minutes" className={inputClass} defaultValue="90"><option value="60">60 mnt</option><option value="75">75 mnt</option><option value="90">90 mnt</option></select>
              </div>
            ))}
          </fieldset>
          <div><SubmitButton>Buat (draf)</SubmitButton></div>
        </ActionForm>
      </Card>
      <Card>
        <h2 className="mb-3 font-semibold">Libur nasional</h2>
        <ActionForm action={addHoliday} className="flex flex-wrap gap-2">
          <input name="day" type="date" required className={`${inputClass} max-w-48`} />
          <input name="name" required placeholder="Nama libur" className={`${inputClass} max-w-xs`} />
          <SubmitButton variant="secondary">Tambah</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
