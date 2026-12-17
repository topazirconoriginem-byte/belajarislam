import Link from "next/link";
import type { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, cx, Empty, Field, inputClass, Notice, Table, td } from "@/components/ui";
import { FAMILY_ENABLED, MEMORIZATION_ENABLED, segmentOn } from "@/lib/features";
import { label, segmentLabel } from "@/lib/format";
import { deleteTopic, reviewMemoText, saveTopic } from "./actions";

type SB = Awaited<ReturnType<typeof createClient>>;
type Cov = {
  topic_id: string; parent_id: string | null; code: string; title: string; node_type: string; segments: string[]; depth_note: Record<string, string>;
  sort_order: number; active: boolean; plans: number; levels_planned: string[]; lessons_total: number; lessons_published: number; quizzes: number; memorization: number;
};
type ClassProg = { class_id: string; class_title: string; status: string; sessions_done: number; sessions_total: number; topics_planned: number; topics_done: number; next_titles: string[] };

const SEGS = [["", "Semua segmen"], ["child", "Anak 3–6"], ["minor", "Remaja 13–17"], ["adult", "Dewasa 18+"]] as const;
const TYPE_LABEL: Record<string, string> = { pillar: "Pilar", component: "Komponen", subcomponent: "Subkomponen", topic: "Topik" };

/** Status cakupan topik daun: hijau = ada rencana sesi & materi/hafalan terbit; kuning = sebagian; merah = belum ada. */
function heat(c: Cov): { tone: "ok" | "warn" | "danger"; text: string } {
  const content = c.lessons_published > 0 || c.memorization > 0;
  if (c.plans > 0 && content) return { tone: "ok", text: "Lengkap" };
  if (c.plans > 0 || c.lessons_total > 0 || c.memorization > 0) return { tone: "warn", text: c.plans > 0 ? "Rencana saja" : "Materi saja" };
  return { tone: "danger", text: "Belum ada" };
}
const dot = { ok: "bg-ok", warn: "bg-warn", danger: "bg-danger" } as const;

/** Tab Silabus (PLAN Silabus Fase 1 & 6): pohon topik, heatmap cakupan, dan topik terlaksana per kelas berjalan. */
export async function Syllabus({ sb, sp, isOps, isReviewer }: { sb: SB; sp: Record<string, string | string[] | undefined>; isOps: boolean; isReviewer: boolean }) {
  const program = typeof sp.program === "string" ? sp.program : "";
  const segmen = typeof sp.segmen === "string" && ["child", "minor", "adult"].includes(sp.segmen) && segmentOn(sp.segmen) ? sp.segmen : FAMILY_ENABLED ? "" : "adult";
  const [{ data: programs }, { data: cov, error }, classes, { data: pendingDoa }] = await Promise.all([
    sb.from("programs").select("id, title").order("sort_order"),
    sb.rpc("rpc_syllabus_coverage", { p_program: program || null, p_segment: segmen || null }),
    isOps ? sb.rpc("rpc_class_syllabus_progress", { p_class: null }) : Promise.resolve({ data: [] }),
    sb.from("memorization_items").select("id, title, text_ar, translit, translation, source_note").eq("kind", "dua").is("text_reviewed_at", null).order("sort_order"),
  ]);
  if (error) return <Notice tone="danger">{error.message}</Notice>;
  const rows = (cov ?? []) as Cov[];
  const kids = (id: string | null) => rows.filter((r) => r.parent_id === id).sort((a, b) => a.sort_order - b.sort_order);
  const leaves = rows.filter((r) => r.node_type === "topic" && r.active);
  const counts = { ok: 0, warn: 0, danger: 0 };
  leaves.forEach((l) => counts[heat(l).tone]++);
  const parents = rows.filter((r) => r.node_type !== "topic");

  const Node = ({ n, depth }: { n: Cov; depth: number }) => {
    const children = kids(n.topic_id);
    if (n.node_type === "topic") {
      const h = heat(n);
      return (
        <li>
          <details className="group rounded-xl border border-line bg-surface px-3 py-2">
            <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
              <span className={cx("size-2.5 shrink-0 rounded-full", dot[h.tone])} aria-hidden />
              <span className={cx("font-medium", !n.active && "text-muted line-through")}>{n.title}</span>
              <span className="text-xs text-muted">{n.plans} sesi · {n.lessons_published}/{n.lessons_total} materi terbit{n.quizzes ? ` · ${n.quizzes} kuis` : ""}{MEMORIZATION_ENABLED && n.memorization ? ` · ${n.memorization} hafalan` : ""}</span>
              <span className="sr-only">Status: {h.text}</span>
              {FAMILY_ENABLED && n.segments.length > 0 && <Badge>{n.segments.map(segmentLabel).join(", ")}</Badge>}
            </summary>
            <div className="mt-2 space-y-2 text-sm">
              {n.levels_planned.length > 0 && <p className="text-muted">Direncanakan di: {n.levels_planned.join(" · ")}</p>}
              {Object.entries(n.depth_note).length > 0 && (
                <ul className="text-xs text-muted">{Object.entries(n.depth_note).filter(([k]) => segmentOn(k)).map(([k, v]) => <li key={k}><b>{segmentLabel(k)}:</b> {v}</li>)}</ul>
              )}
              <TopicForm t={n} parents={parents} />
              <ActionForm action={deleteTopic} className="inline">
                <input type="hidden" name="id" value={n.topic_id} />
                <button className="text-xs font-semibold text-danger underline">Hapus topik</button>
              </ActionForm>
            </div>
          </details>
        </li>
      );
    }
    return (
      <li className={depth === 0 ? "rounded-3xl border border-line bg-surface p-4" : "space-y-2"}>
        <details open={depth < 2} className="space-y-2">
          <summary className="flex cursor-pointer flex-wrap items-center gap-2">
            <b className={depth === 0 ? "text-lg" : ""}>{n.title}</b>
            <Badge>{TYPE_LABEL[n.node_type]}</Badge>
            {!n.active && <Badge tone="warn">Nonaktif</Badge>}
          </summary>
          <details className="text-sm"><summary className="cursor-pointer text-xs text-brand underline">Ubah {TYPE_LABEL[n.node_type].toLowerCase()}</summary><TopicForm t={n} parents={parents} /></details>
          <ul className="space-y-2 border-l-2 border-line pl-3">{children.map((c) => <Node key={c.topic_id} n={c} depth={depth + 1} />)}</ul>
        </details>
      </li>
    );
  };

  return (
    <div className="space-y-5">
      <Notice>Silabus mengajar dalam dua pilar. Tautkan topik ke rencana sesi (Kurikulum → Rencana sesi) agar cakupan terlihat. Hijau = sudah ada rencana sesi dan materi/hafalan terbit; kuning = sebagian; merah = belum ada.</Notice>
      <form className="flex flex-wrap items-end gap-2" action="/admin/konten">
        <input type="hidden" name="tab" value="silabus" />
        <Field label="Program"><select name="program" defaultValue={program} className={inputClass}><option value="">Semua program</option>{programs?.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></Field>
        {FAMILY_ENABLED && <Field label="Segmen"><select name="segmen" defaultValue={segmen} className={inputClass}>{SEGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>}
        <button className="min-h-11 rounded-xl border border-line px-4 text-sm font-semibold hover:bg-brand-soft">Terapkan</button>
      </form>
      <div className="grid gap-3 sm:grid-cols-3">
        {(["ok", "warn", "danger"] as const).map((k) => (
          <Card key={k} className="flex items-center gap-3"><span className={cx("size-3 rounded-full", dot[k])} aria-hidden /><div><p className="text-2xl font-bold tabular-nums">{counts[k]}</p><p className="text-sm text-muted">{k === "ok" ? "Topik lengkap" : k === "warn" ? "Topik sebagian" : "Topik kosong"}</p></div></Card>
        ))}
      </div>
      {rows.length ? <ul className="space-y-3">{kids(null).map((p) => <Node key={p.topic_id} n={p} depth={0} />)}</ul> : <Empty>Belum ada topik.</Empty>}
      <Card><h3 className="mb-2 font-semibold">+ Topik/komponen baru</h3><TopicForm parents={parents} /></Card>

      {MEMORIZATION_ENABLED && pendingDoa?.length ? (
        <section className="space-y-2">
          <h3 className="text-lg font-semibold">Teks doa menunggu tinjauan ({pendingDoa.length})</h3>
          <p className="text-sm text-muted">Peserta melihat label &quot;menunggu tinjauan&quot; sampai peninjau akhir memeriksa teks Arab, latin, arti, dan sumbernya.</p>
          <ul className="grid gap-2 md:grid-cols-2">
            {pendingDoa.map((d) => (
              <li key={d.id} className="space-y-1 rounded-2xl border border-line bg-surface p-3 text-sm">
                <p className="font-semibold">{d.title}</p>
                <p className="quran text-xl leading-loose" dir="rtl" lang="ar">{d.text_ar}</p>
                <p className="italic text-muted">{d.translit}</p>
                <p>{d.translation}</p>
                <p className="text-xs text-muted">Sumber: {d.source_note}</p>
                {isReviewer && (
                  <ActionForm action={reviewMemoText} className="pt-1">
                    <input type="hidden" name="id" value={d.id} />
                    <button className="text-xs font-semibold text-brand underline">Tandai sudah ditinjau</button>
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {isOps && (
        <section className="space-y-2">
          <h3 className="text-lg font-semibold">Cakupan per kelas berjalan</h3>
          <p className="text-sm text-muted">Topik terjadwal di rencana sesi kelas vs topik pada sesi yang sudah selesai.</p>
          {(classes.data as ClassProg[] | null)?.length ? (
            <Table head={["Kelas", "Status", "Sesi selesai", "Topik terlaksana", "Topik berikutnya"]}>
              {(classes.data as ClassProg[]).map((c) => (
                <tr key={c.class_id}>
                  <td className={td}><Link href={`/admin/kelas/${c.class_id}`} className="text-brand underline">{c.class_title}</Link></td>
                  <td className={td}>{label(c.status)}</td>
                  <td className={td}>{c.sessions_done}/{c.sessions_total}</td>
                  <td className={td}>{c.topics_done}/{c.topics_planned}</td>
                  <td className={td}>{c.next_titles.slice(0, 3).join(", ") || "–"}</td>
                </tr>
              ))}
            </Table>
          ) : <Empty>Belum ada kelas terkonfirmasi/berjalan.</Empty>}
        </section>
      )}
    </div>
  );
}

function TopicForm({ t, parents }: { t?: Cov; parents: Cov[] }) {
  const notes = t?.depth_note ?? {};
  return (
    <ActionForm action={saveTopic} className="mt-2 grid gap-2 sm:grid-cols-4">
      {t && <input type="hidden" name="id" value={t.topic_id} />}
      {!t && (
        <>
          <Field label="Induk"><select name="parent_id" required className={inputClass}>{parents.map((p) => <option key={p.topic_id} value={p.topic_id}>{p.code}</option>)}</select></Field>
          <Field label="Kode akhir" hint="huruf kecil, mis. ghibah"><input name="slug" required pattern="[a-z0-9_]+" className={inputClass} /></Field>
          <Field label="Jenis"><select name="node_type" defaultValue="topic" className={inputClass}><option value="topic">Topik</option><option value="subcomponent">Subkomponen</option><option value="component">Komponen</option></select></Field>
        </>
      )}
      <div className={t ? "sm:col-span-3" : ""}><Field label="Judul"><input name="title" required defaultValue={t?.title} className={inputClass} /></Field></div>
      <Field label="Urutan"><input name="sort_order" type="number" defaultValue={t?.sort_order ?? 10} className={inputClass} /></Field>
      <fieldset className={FAMILY_ENABLED ? "sm:col-span-3" : "hidden"}>
        <legend className="mb-1 text-sm font-medium">Segmen (kosong = semua)</legend>
        <div className="flex flex-wrap gap-3 text-sm">
          {SEGS.slice(1).map(([v, l]) => <label key={v} className="flex min-h-11 items-center gap-2"><input type="checkbox" name="segments" value={v} defaultChecked={t?.segments.includes(v)} /> {l}</label>)}
        </div>
      </fieldset>
      {t && <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={t.active} /> Aktif</label>}
      {(!t || t.node_type === "topic") && (["child", "minor", "adult"] as const).map((k) => segmentOn(k) ? (
        <Field key={k} label={`Kedalaman · ${segmentLabel(k)}`}><input name={`depth:${k}`} defaultValue={notes[k] ?? ""} className={inputClass} /></Field>
      ) : <input key={k} type="hidden" name={`depth:${k}`} value={notes[k] ?? ""} />)}
      <div className="self-end"><SubmitButton variant="secondary">{t ? "Simpan" : "Tambah"}</SubmitButton></div>
    </ActionForm>
  );
}
