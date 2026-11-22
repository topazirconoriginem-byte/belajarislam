import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, Field, inputClass, PageHeader } from "@/components/ui";
import { cell, DataTable } from "@/components/data-table";
import { TableToolbar } from "@/components/table-toolbar";
import { ScheduleFields } from "@/components/schedule-fields";
import { label } from "@/lib/format";
import { settingNumbers } from "@/lib/settings";
import { parseTableParams, safeLike } from "@/lib/table-params";
import { addHoliday, createClass } from "../actions";

const STATUSES = ["draft", "open", "confirmed", "running", "completed", "not_met", "cancelled"];

export default async function AdminKelas({ searchParams }: PageProps<"/admin/kelas">) {
  await requireRole("admin");
  const sp = await searchParams;
  const p = parseTableParams(sp, {
    sortable: ["code", "title", "starts_on", "created_at"], defaultSort: "created_at",
    filters: { status: STATUSES, format: ["group", "private"], segment: ["adult", "minor"], group: ["ikhwan", "akhwat"] },
  });
  const sb = await createClient();
  let cq = sb.from("classes")
    .select("id, code, title, format, segment, learning_group, status, capacity, min_quota, starts_on, ends_on, session_count, levels(number), teacher_profiles(display_name), class_members(count)", { count: "exact" })
    .eq("class_members.status", "active")
    .order(p.sort, { ascending: !p.desc }).range(p.from, p.to);
  if (p.q) cq = cq.or(`title.ilike.%${safeLike(p.q)}%,code.ilike.%${safeLike(p.q)}%`);
  if (p.filters.status) cq = cq.eq("status", p.filters.status);
  if (p.filters.format) cq = cq.eq("format", p.filters.format);
  if (p.filters.segment) cq = cq.eq("segment", p.filters.segment);
  if (p.filters.group) cq = cq.eq("learning_group", p.filters.group);
  const [{ data: classes, count }, { data: levels }, { data: teachers }, minutes] = await Promise.all([
    cq,
    sb.from("levels").select("id, number, title, session_count").order("number"),
    sb.from("teacher_profiles").select("user_id, display_name").eq("status", "active"),
    settingNumbers(sb, "group_class.session_minutes", [60, 75, 90]),
  ]);
  return (
    <div className="space-y-5">
      <PageHeader title="Kelas" subtitle={`${count ?? 0} kelas cocok`} action={<div className="flex flex-wrap gap-2"><Link href="/admin/kelas/pendaftaran" className="rounded-full border border-line px-5 py-2.5 text-sm font-semibold">Rekap pendaftaran</Link><a href="#buat" className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-brand-ink">+ Buat kelas</a></div>} />
      <TableToolbar placeholder="Cari judul atau kode" filters={[
        { key: "status", label: "Status", options: STATUSES.map((s) => ({ value: s, label: label(s) })) },
        { key: "format", label: "Format", options: [{ value: "group", label: "Kelompok" }, { value: "private", label: "Privat" }] },
        { key: "segment", label: "Segmen", options: [{ value: "adult", label: "Dewasa" }, { value: "minor", label: "Remaja" }] },
        { key: "group", label: "Kelompok", options: [{ value: "ikhwan", label: "Laki-laki" }, { value: "akhwat", label: "Perempuan" }] },
      ]} />
      <DataTable sp={sp} params={p} total={count ?? 0} columns={[
        { key: "code", label: "Kode", sortable: true }, { key: "title", label: "Kelas", sortable: true }, { key: "format", label: "Format · isi" },
        { key: "segment", label: "Segmen" }, { key: "teacher", label: "Pengajar" }, { key: "starts_on", label: "Mulai–selesai", sortable: true }, { key: "status", label: "Status" },
      ]}>
        {classes?.map((c) => {
          const filled = (c.class_members as unknown as { count: number }[])[0]?.count ?? 0;
          return (
            <tr key={c.id}>
              <td className={cell}><Link href={`/admin/kelas/${c.id}`} className="font-mono text-brand underline">{c.code}</Link></td>
              <td className={cell}><Link href={`/admin/kelas/${c.id}`} className="hover:underline">{c.title}</Link> <span className="text-muted">L{(c.levels as unknown as { number: number }).number}</span></td>
              <td className={cell}>{c.format === "group" ? <>Kelompok <span className="tabular-nums text-muted">{filled}/{c.capacity}</span></> : "Privat"}</td>
              <td className={cell}>{c.segment === "minor" ? "Remaja" : "Dewasa"} · {c.learning_group === "ikhwan" ? "laki-laki" : "perempuan"}</td>
              <td className={cell}>{(c.teacher_profiles as unknown as { display_name: string }).display_name}</td>
              <td className={`${cell} whitespace-nowrap`}>{c.starts_on}{c.ends_on && <span className="block text-xs text-muted">s.d. {c.ends_on}{c.session_count ? ` · ${c.session_count} sesi` : ""}</span>}</td>
              <td className={cell}><Badge tone={c.status === "not_met" ? "danger" : c.status === "open" ? "warn" : c.status === "running" ? "ok" : "neutral"}>{label(c.status)}</Badge></td>
            </tr>
          );
        })}
      </DataTable>

      <details id="buat" className="rounded-3xl border border-line bg-surface p-4 sm:p-6">
        <summary className="cursor-pointer font-semibold">Buat kelas kelompok baru</summary>
        <ActionForm action={createClass} className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Judul"><input name="title" required className={inputClass} placeholder="Tahsin L1 — Malam Laki-laki A" /></Field>
          <Field label="Level"><select name="level_id" required className={inputClass}>{levels?.map((l) => <option key={l.id} value={l.id}>Level {l.number} — {l.title} ({l.session_count} sesi)</option>)}</select></Field>
          <Field label="Pengajar" hint="Aturan sesama jenis & safeguarding ditegakkan otomatis"><select name="teacher_id" required className={inputClass}>{teachers?.map((t) => <option key={t.user_id} value={t.user_id}>{t.display_name}</option>)}</select></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Segmen"><select name="segment" className={inputClass}><option value="adult">Dewasa</option><option value="minor">Remaja</option></select></Field>
            <Field label="Kelompok"><select name="learning_group" className={inputClass}><option value="ikhwan">Laki-laki (ikhwan)</option><option value="akhwat">Perempuan (akhwat)</option></select></Field>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Kapasitas"><input name="capacity" type="number" min={1} max={10} defaultValue={8} className={inputClass} /></Field>
            <Field label="Kuota min"><input name="min_quota" type="number" min={1} max={10} defaultValue={5} className={inputClass} /></Field>
            <Field label="Harga (Rp)"><input name="price_idr" type="number" min={0} step={1000} required className={inputClass} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Tanggal mulai"><input name="starts_on" type="date" required className={inputClass} /></Field>
            <Field label="Jumlah sesi" hint="Kosong = ikut level"><input name="session_count" type="number" min={1} max={60} placeholder="mis. 8" className={inputClass} /></Field>
          </div>
          <div className="sm:col-span-2"><ScheduleFields minutes={minutes} />
            <p className="mt-1 text-xs text-muted">Tanggal selesai dihitung otomatis dari hari pertemuan + jumlah sesi (libur nasional dilewati). Materi tiap sesi disalin dari rencana sesi level.</p></div>
          <div><SubmitButton>Buat (draf)</SubmitButton></div>
        </ActionForm>
      </details>

      <Card>
        <h2 className="mb-3 font-semibold">Libur nasional</h2>
        <p className="mb-2 text-xs text-muted">Sesi tidak dibuat pada tanggal libur saat kelas dibuka.</p>
        <ActionForm action={addHoliday} className="flex flex-wrap gap-2">
          <input name="day" type="date" required className={`${inputClass} max-w-48`} />
          <input name="name" required placeholder="Nama libur" className={`${inputClass} max-w-xs`} />
          <SubmitButton variant="secondary">Tambah</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
