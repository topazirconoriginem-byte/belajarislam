import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, Field, inputClass, PageHeader } from "@/components/ui";
import { cell, DataTable } from "@/components/data-table";
import { TableToolbar } from "@/components/table-toolbar";
import { ScheduleFields } from "@/components/schedule-fields";
import { FAMILY_ENABLED, PRIVATE_CREDITS_ENABLED, PRIVATE_GROUP_ENABLED, segmentOn, SEGMENTS } from "@/lib/features";
import { groupLabel, idr, label, levelLabel, segmentLabel } from "@/lib/format";
import { settingNumber, settingNumbers } from "@/lib/settings";
import { parseTableParams, safeLike } from "@/lib/table-params";
import { addHoliday, createClass, createPrivateClass, openPrivateClass } from "../actions";

const STATUSES = ["draft", "open", "confirmed", "running", "completed", "not_met", "cancelled"];

export default async function AdminKelas({ searchParams }: PageProps<"/admin/kelas">) {
  await requireRole("admin");
  const sp = await searchParams;
  const p = parseTableParams(sp, {
    sortable: ["code", "title", "starts_on", "created_at"], defaultSort: "created_at",
    filters: { status: STATUSES, format: ["group", "private"], segment: [...SEGMENTS], group: ["ikhwan", "akhwat", "campuran"] },
  });
  const sb = await createClient();
  let cq = sb.from("classes")
    .select("id, code, title, format, segment, learning_group, status, capacity, min_quota, starts_on, ends_on, session_count, client_name, levels(number, title, track), teacher_profiles(display_name), class_members(count)", { count: "exact" })
    .eq("class_members.status", "active").eq("purpose", "regular")
    .order(p.sort, { ascending: !p.desc }).range(p.from, p.to);
  if (p.q) cq = cq.or(`title.ilike.%${safeLike(p.q)}%,code.ilike.%${safeLike(p.q)}%`);
  if (p.filters.status) cq = cq.eq("status", p.filters.status);
  if (p.filters.format) cq = cq.eq("format", p.filters.format);
  if (p.filters.segment) cq = cq.eq("segment", p.filters.segment);
  if (p.filters.group) cq = p.filters.group === "campuran" ? cq.is("learning_group", null) : cq.eq("learning_group", p.filters.group);
  const [{ data: classes, count }, { data: levels }, { data: teachers }, minutes, perSession, { data: paidPrivate }, { data: opened }] = await Promise.all([
    cq,
    sb.from("levels").select("id, number, title, track, segment, session_count, programs(title, sort_order)").eq("status", "published").order("number"),
    sb.from("teacher_profiles").select("user_id, display_name").eq("status", "active"),
    settingNumbers(sb, "group_class.session_minutes", [60, 75, 90]),
    settingNumber(sb, "pricing.group_per_session", 50000),
    sb.from("orders").select("id, beneficiary:beneficiary_id(full_name, learning_group), order_items!inner(products!inner(name, kind, level_id, credits))").eq("status", "paid")
      .eq("order_items.products.kind", "private_credits").not("order_items.products.level_id", "is", null).order("paid_at"),
    sb.from("classes").select("source_order_id").not("source_order_id", "is", null),
  ]);
  // Privat lunas yang belum punya kelas (tanpa kredit: admin yang menjadwalkan)
  type PrivateOrder = { id: string; beneficiary: { full_name: string; learning_group: string | null } | null; order_items: { products: { name: string; credits: number } }[] };
  const openedIds = new Set((opened ?? []).map((c) => c.source_order_id));
  const privateOrders = ((paidPrivate ?? []) as unknown as PrivateOrder[]).filter((o) => !openedIds.has(o.id));
  // Opsi kurikulum dikelompokkan per program; kurikulum standar didahulukan
  type LvlOpt = { id: string; number: number; title: string; track: string; segment: string | null; session_count: number; programs: { title: string; sort_order: number } | null };
  const lvls = ((levels ?? []) as unknown as LvlOpt[]).filter((l) => segmentOn(l.segment)).sort((a, b) => (a.programs?.sort_order ?? 0) - (b.programs?.sort_order ?? 0) || (a.track === b.track ? a.number - b.number : a.track === "standard" ? -1 : 1));
  const progTitles = [...new Set(lvls.map((l) => l.programs?.title ?? "Lainnya"))];
  const levelOptions = progTitles.map((pt) => (
    <optgroup key={pt} label={pt}>
      {lvls.filter((l) => (l.programs?.title ?? "Lainnya") === pt).map((l) => (
        <option key={l.id} value={l.id}>{levelLabel(l)}{l.segment ? ` · ${segmentLabel(l.segment)}` : ""} ({l.session_count} sesi)</option>
      ))}
    </optgroup>
  ));
  const segmentOptions = <><option value="adult">Dewasa</option>{FAMILY_ENABLED && <><option value="child">Anak 3–6</option><option value="minor">Remaja 13–17</option></>}</>;
  const groupOptions = <><option value="">Campuran (laki-laki & perempuan)</option><option value="ikhwan">Laki-laki (ikhwan)</option><option value="akhwat">Perempuan (akhwat)</option></>;
  return (
    <div className="space-y-5">
      <PageHeader title="Kelas" subtitle={`${count ?? 0} kelas cocok`} action={<div className="flex flex-wrap gap-2"><Link href="/admin/kelas/pendaftaran" className="rounded-full border border-line px-5 py-2.5 text-sm font-semibold">Rekap pendaftaran</Link><a href="#buat" className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-brand-ink">+ Buat kelas</a></div>} />
      <TableToolbar placeholder="Cari judul atau kode" filters={[
        { key: "status", label: "Status", options: STATUSES.map((s) => ({ value: s, label: label(s) })) },
        { key: "format", label: "Format", options: [{ value: "group", label: "Kelompok" }, { value: "private", label: "Privat" }] },
        ...(FAMILY_ENABLED ? [{ key: "segment", label: "Segmen", options: [{ value: "adult", label: "Dewasa" }, { value: "minor", label: "Remaja" }, { value: "child", label: "Anak" }] }] : []),
        { key: "group", label: "Kelompok", options: [{ value: "ikhwan", label: "Laki-laki" }, { value: "akhwat", label: "Perempuan" }, { value: "campuran", label: "Campuran" }] },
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
              <td className={cell}><Link href={`/admin/kelas/${c.id}`} className="hover:underline">{c.title}</Link> <span className="block text-xs text-muted">{levelLabel(c.levels as unknown as { number: number; title: string; track: string })}{c.client_name ? ` · ${c.client_name}` : ""}</span></td>
              <td className={cell}>{c.format === "group" ? <>Kelompok <span className="tabular-nums text-muted">{filled}/{c.capacity}</span></> : "Privat"}</td>
              <td className={cell}>{segmentLabel(c.segment)} · {groupLabel(c.learning_group).toLowerCase()}</td>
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
          <Field label="Judul"><input name="title" required className={inputClass} placeholder="Tahsin Pemula 1, Senin Malam" /></Field>
          <Field label="Kurikulum" hint="Materi sesi disalin dari kurikulum ini"><select name="level_id" required className={inputClass}>{levelOptions}</select></Field>
          <Field label="Pengajar" hint="Kelas khusus laki-laki atau perempuan butuh pengajar sesama jenis"><select name="teacher_id" required className={inputClass}>{teachers?.map((t) => <option key={t.user_id} value={t.user_id}>{t.display_name}</option>)}</select></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Segmen"><select name="segment" className={inputClass}>{segmentOptions}</select></Field>
            <Field label="Kelompok" hint={FAMILY_ENABLED ? "Kelas remaja tidak boleh campuran" : undefined}><select name="learning_group" className={inputClass}>{groupOptions}</select></Field>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Kapasitas"><input name="capacity" type="number" min={1} max={10} defaultValue={8} className={inputClass} /></Field>
            <Field label="Kuota min"><input name="min_quota" type="number" min={1} max={10} defaultValue={4} className={inputClass} /></Field>
            <Field label="Harga (Rp)" hint={`Kosong = ${idr(perSession)} × sesi`}><input name="price_idr" type="number" min={0} step={1000} className={inputClass} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Tanggal mulai"><input name="starts_on" type="date" required className={inputClass} /></Field>
            <Field label="Jumlah sesi" hint="Kosong = ikut level"><input name="session_count" type="number" min={1} max={60} placeholder="mis. 8" className={inputClass} /></Field>
          </div>
          <div className="sm:col-span-2"><ScheduleFields minutes={minutes} />
            <p className="mt-1 text-xs text-muted">Tanggal selesai dihitung otomatis dari hari pertemuan + jumlah sesi (libur nasional dilewati). Materi tiap sesi disalin dari rencana sesi kurikulum.</p></div>
          <div><SubmitButton>Buat (draf)</SubmitButton></div>
        </ActionForm>
      </details>

      {!PRIVATE_CREDITS_ENABLED && privateOrders.length > 0 && (
        <section id="privat" className="scroll-mt-20 space-y-3 rounded-3xl border border-line bg-surface p-4 sm:p-6">
          <h2 className="font-semibold">Privat menunggu jadwal ({privateOrders.length})</h2>
          <p className="text-sm text-muted">Sudah lunas. Sepakati jadwal dengan peserta, lalu tetapkan pengajar. Pertemuan dibuat otomatis sesuai kelasnya.</p>
          {privateOrders.map((o) => (
            <details key={o.id} className="rounded-2xl border border-line p-3">
              <summary className="cursor-pointer text-sm"><b>{o.beneficiary?.full_name}</b> ({groupLabel(o.beneficiary?.learning_group ?? null)}) · {o.order_items[0]?.products.name} · {o.order_items[0]?.products.credits} pertemuan</summary>
              <ActionForm action={openPrivateClass} className="mt-3 grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="order_id" value={o.id} />
                <Field label="Pengajar" hint="Harus sesama jenis"><select name="teacher_id" required className={inputClass}>{teachers?.map((t) => <option key={t.user_id} value={t.user_id}>{t.display_name}</option>)}</select></Field>
                <Field label="Tanggal mulai"><input name="starts_on" type="date" required className={inputClass} /></Field>
                <div className="sm:col-span-2"><ScheduleFields minutes={[60]} /></div>
                <div><SubmitButton>Jadwalkan</SubmitButton></div>
              </ActionForm>
            </details>
          ))}
        </section>
      )}

      {PRIVATE_GROUP_ENABLED && <details id="instansi" className="rounded-3xl border border-line bg-surface p-4 sm:p-6">
        <summary className="cursor-pointer font-semibold">Buat kelas privat instansi / perusahaan</summary>
        <p className="mt-2 text-sm text-muted">Kelas khusus satu klien: jadwal tetap, kuota peserta, tagihan di luar sistem. Setelah dibuat, bagikan kode/tautan gabung ke peserta (karyawan). Mereka mendaftar akun lalu bergabung tanpa pembayaran.</p>
        <ActionForm action={createPrivateClass} className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Nama instansi"><input name="client_name" required className={inputClass} placeholder="PT Contoh Sejahtera" /></Field>
          <Field label="Judul kelas"><input name="title" required className={inputClass} placeholder="Tahsin Karyawan PT Contoh" /></Field>
          <Field label="Kurikulum"><select name="level_id" required className={inputClass}>{levelOptions}</select></Field>
          <Field label="Pengajar"><select name="teacher_id" required className={inputClass}>{teachers?.map((t) => <option key={t.user_id} value={t.user_id}>{t.display_name}</option>)}</select></Field>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Kuota peserta"><input name="capacity" type="number" min={1} max={100} defaultValue={15} className={inputClass} /></Field>
            <Field label="Segmen"><select name="segment" className={inputClass}>{segmentOptions}</select></Field>
            <Field label="Kelompok"><select name="learning_group" defaultValue="" className={inputClass}>{groupOptions}</select></Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Tanggal mulai"><input name="starts_on" type="date" required className={inputClass} /></Field>
            <Field label="Jumlah sesi"><input name="session_count" type="number" min={1} max={60} defaultValue={8} required className={inputClass} /></Field>
          </div>
          <div className="sm:col-span-2"><ScheduleFields minutes={minutes} /></div>
          <div className="sm:col-span-2"><Field label="Catatan kontrak/tagihan (internal)"><input name="contract_note" className={inputClass} placeholder="Mis. Invoice per termin, PIC Bu Rina (HRD)" /></Field></div>
          <div><SubmitButton>Buat kelas instansi</SubmitButton></div>
        </ActionForm>
      </details>}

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
