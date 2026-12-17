import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, Field, inputClass, Notice, PageHeader } from "@/components/ui";
import { pickTab, Tabs } from "@/components/tabs";
import { FAMILY_ENABLED, PRIVATE_CREDITS_ENABLED, PRIVATE_GROUP_ENABLED, segmentOn } from "@/lib/features";
import { AUDIENCE_LABEL, idr, label, levelLabel } from "@/lib/format";
import { createProduct, createPromo, updateLevel, updateProduct, updateProgram, updatePromo, updateSetting } from "../actions";

const TABS = ["program", "harga", "promo", "opsi"] as const;
const CONTENT_STATUS = ["draft", "published", "archived"];
/** Kunci kebijakan yang ditampilkan sebagai opsi katalog (sisanya di halaman Kebijakan). */
const OPTION_KEYS = ["private.session_minutes", "group_class.session_minutes", "group_class.min_quota", "group_class.max_capacity"];

/** Katalog yang bisa dikustom admin: program & level, paket & harga, kode promo, opsi durasi/kapasitas. */
export default async function Katalog({ searchParams }: PageProps<"/admin/katalog">) {
  await requireRole("admin");
  const tab = pickTab((await searchParams).tab, TABS, "program");
  const sb = await createClient();
  return (
    <div className="space-y-5">
      <PageHeader title="Katalog" subtitle="Atur apa yang dijual dan ditampilkan ke publik. Setiap perubahan tercatat di audit log." />
      <Tabs base="/admin/katalog" active={tab} tabs={[
        { key: "program", label: "Program & Level" }, { key: "harga", label: "Paket & Harga" }, { key: "promo", label: "Kode promo" }, { key: "opsi", label: "Opsi" },
      ]} />
      {tab === "program" && <Programs sb={sb} />}
      {tab === "harga" && <Prices sb={sb} />}
      {tab === "promo" && <Promos sb={sb} />}
      {tab === "opsi" && <Options sb={sb} />}
    </div>
  );
}

type SB = Awaited<ReturnType<typeof createClient>>;

async function Programs({ sb }: { sb: SB }) {
  const { data: programs } = await sb.from("programs")
    .select("id, slug, title, summary, description, status, sort_order, levels(id, number, title, track, focus, typical_learner, duration_weeks, status)")
    .order("sort_order");
  return (
    <div className="space-y-4">
      {programs?.map((pr) => (
        <Card key={pr.id} className="space-y-4">
          <ActionForm action={updateProgram} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="id" value={pr.id} />
            <Field label="Nama program"><input name="title" defaultValue={pr.title} required className={inputClass} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Status"><select name="status" defaultValue={pr.status} className={inputClass}>{CONTENT_STATUS.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></Field>
              <Field label="Urutan"><input name="sort_order" type="number" defaultValue={pr.sort_order} className={inputClass} /></Field>
            </div>
            <Field label="Ringkasan (tampil di kartu)"><input name="summary" defaultValue={pr.summary ?? ""} className={inputClass} /></Field>
            <Field label="Deskripsi"><input name="description" defaultValue={pr.description ?? ""} className={inputClass} /></Field>
            <div><SubmitButton variant="secondary">Simpan program</SubmitButton></div>
          </ActionForm>
          <div className="divide-y divide-line rounded-2xl border border-line">
            {(pr.levels as { id: string; number: number; title: string; track: string; focus: string | null; typical_learner: string | null; duration_weeks: number; status: string }[])
              .sort((a, b) => a.number - b.number).map((l) => (
              <details key={l.id} className="p-3">
                <summary className="flex cursor-pointer flex-wrap items-center gap-2">
                  <b>{levelLabel(l)}</b> <span className="text-sm text-muted">· {l.duration_weeks} minggu</span>
                  <Badge tone={l.status === "published" ? "ok" : "neutral"}>{label(l.status)}</Badge>
                </summary>
                <ActionForm action={updateLevel} className="mt-3 grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="id" value={l.id} />
                  <Field label="Judul level"><input name="title" defaultValue={l.title} required className={inputClass} /></Field>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Durasi (minggu)"><input name="duration_weeks" type="number" min={1} max={52} defaultValue={l.duration_weeks} className={inputClass} /></Field>
                    <Field label="Status"><select name="status" defaultValue={l.status} className={inputClass}>{CONTENT_STATUS.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></Field>
                  </div>
                  <Field label="Fokus belajar"><input name="focus" defaultValue={l.focus ?? ""} className={inputClass} /></Field>
                  <Field label="Cocok untuk"><input name="typical_learner" defaultValue={l.typical_learner ?? ""} className={inputClass} /></Field>
                  <div className="flex flex-wrap items-center gap-3">
                    <SubmitButton variant="secondary">Simpan level</SubmitButton>
                    <Link href="/admin/konten" className="text-sm text-brand underline">Atur rubrik & materi →</Link>
                  </div>
                </ActionForm>
              </details>
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}


type PkgRow = { audience?: string; max_participants?: number; session_minutes?: number | null; segment?: string | null; program_id?: string | null; description?: string | null };
/** Atribut paket privat dinamis: jenis, jumlah peserta, durasi, segmen, program, deskripsi. */
function PkgFields({ p, programs }: { p?: PkgRow; programs: { id: string; title: string }[] }) {
  return (
    <>
      <Field label="Jenis"><select name="audience" defaultValue={p?.audience ?? "individual"} className={inputClass}>{Object.entries(AUDIENCE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
      <Field label="Maks peserta"><input name="max_participants" type="number" min={1} max={100} defaultValue={p?.max_participants ?? 1} className={inputClass} /></Field>
      <Field label="Durasi/sesi (mnt)" hint="Kosong = pilihan umum"><input name="session_minutes" type="number" min={15} max={240} defaultValue={p?.session_minutes ?? ""} className={inputClass} /></Field>
      <Field label="Segmen"><select name="segment" defaultValue={p?.segment ?? ""} className={inputClass}><option value="">Semua usia</option>{FAMILY_ENABLED && <><option value="child">Anak 3–6</option><option value="minor">Remaja</option></>}<option value="adult">Dewasa</option></select></Field>
      <Field label="Program"><select name="program_id" defaultValue={p?.program_id ?? ""} className={inputClass}><option value="">Semua program</option>{programs.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select></Field>
      <div className="sm:col-span-3"><Field label="Deskripsi"><input name="description" defaultValue={p?.description ?? ""} className={inputClass} placeholder="Mis. cocok untuk belajar bersama teman" /></Field></div>
    </>
  );
}

async function Prices({ sb }: { sb: SB }) {
  const [{ data: products }, { data: programs }] = await Promise.all([
    sb.from("products")
      .select("id, kind, name, description, credits, validity_days, price_idr, active, audience, max_participants, session_minutes, segment, program_id, classes:class_id(code, status)")
      .order("kind").order("price_idr"),
    sb.from("programs").select("id, title").order("sort_order"),
  ]);
  const priv = (products ?? []).filter((p) => p.kind === "private_credits" && segmentOn(p.segment) && (PRIVATE_GROUP_ENABLED || p.max_participants === 1));
  const other = (products ?? []).filter((p) => p.kind !== "private_credits" && (p.kind !== "placement_test" || p.active))
    .sort((a, b) => Number(b.kind === "trial") - Number(a.kind === "trial"));
  return (
    <div className="space-y-4">
      <Notice>Perubahan harga hanya berlaku untuk checkout berikutnya. Order yang sudah dibuat (termasuk yang menunggu pembayaran) tetap memakai harga lamanya.</Notice>
      <Card>
        <h2 className="mb-1 font-semibold">Harga kelas privat</h2>
        <p className="mb-3 text-xs text-muted">{PRIVATE_GROUP_ENABLED ? <>Privat 1-1, {FAMILY_ENABLED && "keluarga/"}grup kecil (beberapa peserta dalam satu sesi, kredit dipotong per sesi), atau instansi. Kelas instansi berjadwal tetap dibuat dari menu Kelas → &quot;Buat kelas privat instansi&quot;.</> : "Privat 1-1 per kelas silabus. Matikan \"Dijual\" untuk kelas yang tidak dibuka privat."}</p>
        <div className="space-y-3">
          {priv.map((p) => (
            <ActionForm key={p.id} action={updateProduct} className="grid items-end gap-2 rounded-2xl border border-line p-3 sm:grid-cols-4">
              <input type="hidden" name="id" value={p.id} />
              <Field label="Nama paket"><input name="name" defaultValue={p.name} required className={inputClass} /></Field>
              <Field label="Jumlah sesi"><input name="credits" type="number" min={1} defaultValue={p.credits ?? 1} className={inputClass} /></Field>
              {PRIVATE_CREDITS_ENABLED && <Field label="Berlaku (hari)"><input name="validity_days" type="number" min={1} defaultValue={p.validity_days ?? 90} className={inputClass} /></Field>}
              <Field label="Harga (Rp)"><input name="price_idr" type="number" min={0} step={1000} defaultValue={p.price_idr} className={inputClass} /></Field>
              <PkgFields p={p} programs={programs ?? []} />
              <div className="flex items-center gap-3 sm:col-span-4">
                <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={p.active} /> Dijual</label>
                <SubmitButton variant="secondary">Simpan</SubmitButton>
              </div>
            </ActionForm>
          ))}
        </div>
        <details className="mt-4">
          <summary className="cursor-pointer text-sm font-semibold text-brand">+ Tambah paket privat</summary>
          <ActionForm action={createProduct} className="mt-3 grid items-end gap-2 sm:grid-cols-4">
            <Field label="Nama paket"><input name="name" required placeholder="Privat Tahsin 4 sesi" className={inputClass} /></Field>
            <Field label="Jumlah sesi"><input name="credits" type="number" required min={1} defaultValue={8} className={inputClass} /></Field>
            {PRIVATE_CREDITS_ENABLED && <Field label="Berlaku (hari)"><input name="validity_days" type="number" defaultValue={90} className={inputClass} /></Field>}
            <Field label="Harga (Rp)"><input name="price_idr" type="number" required min={0} step={1000} className={inputClass} /></Field>
            <PkgFields programs={programs ?? []} />
            <div className="sm:col-span-4"><SubmitButton variant="secondary">Tambah paket</SubmitButton></div>
          </ActionForm>
        </details>
      </Card>
      <Card>
        <h2 className="mb-1 font-semibold">Harga trial & kelas kelompok</h2>
        <p className="mb-3 text-xs text-muted">Harga kelas juga bisa diubah dari halaman detail kelas.</p>
        <div className="space-y-2">
          {other.map((p) => {
            const cls = p.classes as unknown as { code: string; status: string } | null;
            return (
              <ActionForm key={p.id} action={updateProduct} className="grid items-end gap-2 rounded-2xl border border-line p-3 sm:grid-cols-[2fr_1fr_auto_auto]">
                <input type="hidden" name="id" value={p.id} /><input type="hidden" name="description" value={p.description ?? ""} />
                <Field label={p.kind === "trial" ? `Trial 1-on-1 · ${p.session_minutes ?? 30} menit` : p.kind === "placement_test" ? "Tes penempatan" : `Kelas ${cls?.code ?? ""} · ${label(cls?.status)}`}><input name="name" defaultValue={p.name} required className={inputClass} /></Field>
                <Field label="Harga (Rp)"><input name="price_idr" type="number" min={0} step={1000} defaultValue={p.price_idr} className={inputClass} /></Field>
                <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={p.active} /> Dijual</label>
                <SubmitButton variant="secondary">Simpan</SubmitButton>
              </ActionForm>
            );
          })}
          {!other.length && <p className="text-sm text-muted">Belum ada.</p>}
        </div>
      </Card>
    </div>
  );
}

async function Promos({ sb }: { sb: SB }) {
  const { data: promos } = await sb.from("promo_codes").select("id, code, percent_off, amount_off, used_count, quota, valid_until, active").order("code");
  return (
    <Card className="space-y-3">
      {promos?.map((p) => (
        <ActionForm key={p.id} action={updatePromo} className="grid items-end gap-2 rounded-2xl border border-line p-3 sm:grid-cols-[1.5fr_1fr_1fr_auto_auto]">
          <input type="hidden" name="id" value={p.id} />
          <div><div className="font-mono font-semibold">{p.code}</div><div className="text-xs text-muted">{p.percent_off ? `Diskon ${p.percent_off}%` : `Potongan ${idr(p.amount_off ?? 0)}`} · terpakai {p.used_count}</div></div>
          <Field label="Kuota (kosong = ∞)"><input name="quota" type="number" min={p.used_count || 1} defaultValue={p.quota ?? ""} className={inputClass} /></Field>
          <Field label="Berlaku sampai"><input name="valid_until" type="date" defaultValue={p.valid_until?.slice(0, 10) ?? ""} className={inputClass} /></Field>
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={p.active} /> Aktif</label>
          <SubmitButton variant="secondary">Simpan</SubmitButton>
        </ActionForm>
      ))}
      {!promos?.length && <p className="text-sm text-muted">Belum ada kode promo.</p>}
      <details>
        <summary className="cursor-pointer text-sm font-semibold text-brand">+ Buat kode promo</summary>
        <ActionForm action={createPromo} className="mt-3 grid gap-2 sm:grid-cols-3">
          <input name="code" required placeholder="KODE" className={inputClass} /><input name="percent_off" type="number" min={1} max={100} placeholder="% diskon" className={inputClass} />
          <input name="amount_off" type="number" min={1} placeholder="atau potongan Rp" className={inputClass} /><input name="quota" type="number" min={1} placeholder="Kuota" className={inputClass} />
          <input name="valid_until" type="date" aria-label="Berlaku sampai" className={inputClass} /><SubmitButton variant="secondary">Buat</SubmitButton>
        </ActionForm>
      </details>
    </Card>
  );
}

async function Options({ sb }: { sb: SB }) {
  const { data: settings } = await sb.from("policy_settings").select("key, value, description").in("key", OPTION_KEYS).order("key");
  return (
    <div className="space-y-3">
      {settings?.map((s) => {
        const isList = Array.isArray(s.value);
        return (
          <Card key={s.key}>
            <ActionForm action={updateSetting} className="grid items-end gap-2 sm:grid-cols-[1fr_260px_auto]">
              <input type="hidden" name="key" value={s.key} />
              <input type="hidden" name="format" value={isList ? "list" : "number"} />
              <div><p className="font-semibold">{s.description}</p><p className="font-mono text-xs text-muted">{s.key}</p></div>
              <Field label={isList ? "Pilihan (pisahkan koma)" : "Nilai"}>
                <input name="value" defaultValue={isList ? (s.value as number[]).join(", ") : String(s.value)} inputMode="numeric" className={inputClass} />
              </Field>
              <SubmitButton variant="secondary">Simpan</SubmitButton>
            </ActionForm>
          </Card>
        );
      })}
      <p className="text-sm text-muted">Kebijakan lain (SLA, pembatalan, retensi, bobot progres) ada di <Link href="/admin/pengaturan" className="text-brand underline">Kebijakan</Link>.</p>
    </div>
  );
}
