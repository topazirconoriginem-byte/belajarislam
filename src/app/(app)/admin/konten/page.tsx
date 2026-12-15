import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, cx, Empty, Field, inputClass, Notice, PageHeader } from "@/components/ui";
import { pickTab, Tabs } from "@/components/tabs";
import { FAMILY_ENABLED, segmentOn } from "@/lib/features";
import { label, levelLabel, segmentLabel } from "@/lib/format";
import { contentReview } from "../actions";
import { SessionPlanEditor, type SessionPlan } from "@/components/session-plan-editor";
import { hasRole } from "@/lib/auth";
import { topicOptions, type TopicOption } from "@/lib/syllabus";
import type { Outcome } from "@/components/outcomes";
import { Syllabus } from "./silabus";
import {
  applyTemplate, deleteTemplate, duplicateTemplate, saveCompetency, saveLesson, saveLevel, saveLevelOutcomes, saveLevelRubric, saveLevelSessionPlan, saveModule,
  saveProgram, saveRubricAsTemplate, saveTemplate, setContainerStatus,
} from "./actions";

type SB = Awaited<ReturnType<typeof createClient>>;
type Comp = { id: string; code: string; name: string; description: string | null; descriptors: Record<string, string>; sort_order: number; active: boolean };
type Tpl = { id: string; name: string; description: string | null; is_system: boolean; rubric_template_items: { competency_id: string; required: boolean; min_score: number; sort_order: number }[] };
type Lesson = { id: string; title: string; kind: string; label: string; status: string; version: number; body_md: string | null; quran_range: { surah: number; from: number; to: number } | null; est_minutes: number; is_required: boolean; sort_order: number; musyrif_reviewed_by: string | null };
type Mod = { id: string; title: string; status: string; sort_order: number; lessons: Lesson[] };
type LC = { competency_id: string; required: boolean; min_score: number; sort_order: number };
type Lvl = { id: string; number: number; title: string; track: string; segment: string | null; focus: string | null; typical_learner: string | null; duration_weeks: number; session_count: number; status: string; outcomes: Outcome[]; level_competencies: LC[]; modules: Mod[];
  level_session_plans: { seq: number; title: string; summary: string | null; objectives: string | null; body_md: string | null; level_session_plan_lessons: { lesson_id: string; sort_order: number }[]; level_session_plan_topics: { topic_id: string }[] }[] };

const TABS = ["kurikulum", "silabus", "kompetensi", "template"] as const;
const KINDS: Record<string, string> = { reading: "Bacaan", video: "Video", audio: "Audio", pdf: "PDF", quran_text: "Teks Al-Qur'an", quiz: "Kuis" };
const LABELS: Record<string, string> = { general_education: "Pendidikan umum", quran_text: "Teks Al-Qur'an", hadith_source: "Hadis/sumber", teacher_explanation: "Penjelasan pengajar" };
const SCALE = ["", "Belum", "Berkembang", "Cakap", "Mahir"];

/** FR-CLS-01 + §13.2: tim kurikulum menyusun program → level → modul → materi, rubrik per level dari template atau buatan sendiri. */
export default async function AdminKonten({ searchParams }: PageProps<"/admin/konten">) {
  const viewer = await requireRole("admin", "content_reviewer");
  const sp = await searchParams;
  const tab = pickTab(sp.tab, TABS, "kurikulum");
  const sb = await createClient();
  const [{ data: comps }, { data: tpls }] = await Promise.all([
    sb.from("competencies").select("id, code, name, description, descriptors, sort_order, active").order("sort_order"),
    sb.from("rubric_templates").select("id, name, description, is_system, rubric_template_items(competency_id, required, min_score, sort_order)").order("is_system", { ascending: false }).order("name"),
  ]);
  return (
    <div className="space-y-5">
      <PageHeader title="Konten & Kurikulum" subtitle="Susun program, level, modul, dan materi. Materi baru terbit setelah direview pengawas mutu (musyrif) lalu peninjau akhir (pengajar senior)." />
      <Tabs base="/admin/konten" active={tab} tabs={[{ key: "kurikulum", label: "Kurikulum" }, { key: "silabus", label: "Silabus & cakupan" }, { key: "kompetensi", label: "Kompetensi penilaian" }, { key: "template", label: "Template rubrik" }]} />
      {tab === "kurikulum" && <Curriculum sb={sb} sp={sp} comps={(comps ?? []) as Comp[]} tpls={(tpls ?? []) as Tpl[]} />}
      {tab === "silabus" && <Syllabus sb={sb} sp={sp} isOps={hasRole(viewer, "admin")} isReviewer={hasRole(viewer, "content_reviewer")} />}
      {tab === "kompetensi" && <Competencies comps={(comps ?? []) as Comp[]} />}
      {tab === "template" && <Templates comps={(comps ?? []) as Comp[]} tpls={(tpls ?? []) as Tpl[]} />}
    </div>
  );
}

const statusBtn = (table: string, id: string, status: string) => (
  <ActionForm action={setContainerStatus} className="inline-flex items-center gap-2">
    <input type="hidden" name="table" value={table} /><input type="hidden" name="id" value={id} />
    <input type="hidden" name="status" value={status === "published" ? "archived" : "published"} />
    <button className="text-xs font-semibold text-brand underline">{status === "published" ? "Arsipkan" : "Terbitkan"}</button>
  </ActionForm>
);

// ---------------------------------------------------------------------------
async function Curriculum({ sb, sp, comps, tpls }: { sb: SB; sp: Record<string, string | string[] | undefined>; comps: Comp[]; tpls: Tpl[] }) {
  const { data: programs } = await sb.from("programs").select("id, slug, title, summary, description, status, sort_order, recitation_enabled").order("sort_order");
  const pid = typeof sp.program === "string" && programs?.some((p) => p.id === sp.program) ? sp.program : programs?.[0]?.id;
  const program = programs?.find((p) => p.id === pid);
  const { data: levels } = pid
    ? await sb.from("levels").select("id, number, title, track, segment, focus, typical_learner, duration_weeks, session_count, status, outcomes, level_session_plans(seq, title, summary, objectives, body_md, level_session_plan_lessons(lesson_id, sort_order), level_session_plan_topics(topic_id)), level_competencies(competency_id, required, min_score, sort_order), modules(id, title, status, sort_order, lessons(id, title, kind, label, status, version, body_md, quran_range, est_minutes, is_required, sort_order, musyrif_reviewed_by))").eq("program_id", pid).order("number")
    : { data: [] };
  const active = comps.filter((c) => c.active);
  const topics: TopicOption[] = await topicOptions(sb);

  return (
    <div className="grid gap-5 lg:grid-cols-[240px_1fr]">
      <aside className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">Program</p>
        {programs?.map((p) => (
          <Link key={p.id} href={`/admin/konten?tab=kurikulum&program=${p.id}`} className={cx("block rounded-xl border px-3 py-2 text-sm", p.id === pid ? "border-brand bg-brand-soft font-semibold" : "border-line hover:bg-brand-soft")}>
            {p.title} <span className="block text-xs font-normal text-muted">{label(p.status)}</span>
          </Link>
        ))}
        <details className="rounded-xl border border-dashed border-line p-3">
          <summary className="cursor-pointer text-sm font-semibold text-brand">+ Program baru</summary>
          <ProgramForm />
        </details>
      </aside>

      <div className="min-w-0 space-y-4">
        {!program ? <Empty>Belum ada program. Buat program pertama di samping.</Empty> : <>
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-bold">{program.title} <Badge tone={program.status === "published" ? "ok" : "neutral"}>{label(program.status)}</Badge></h2>
              {statusBtn("programs", program.id, program.status)}
            </div>
            <details><summary className="cursor-pointer text-sm font-semibold text-brand">Ubah program</summary><ProgramForm p={program} /></details>
          </Card>

          {(levels as Lvl[] | null)?.filter((l) => segmentOn(l.segment)).map((l) => (
            <details key={l.id} className="rounded-3xl border border-line bg-surface p-4 sm:p-5" open={sp.level === l.id}>
              <summary className="flex cursor-pointer flex-wrap items-center gap-2">
                <b>{levelLabel(l)}</b> <Badge>{l.track === "standard" ? `Kurikulum standar · ${segmentLabel(l.segment)}` : "Kelas khusus berjenjang"}</Badge>
                <Badge tone={l.status === "published" ? "ok" : "neutral"}>{label(l.status)}</Badge>
                <span className="text-sm text-muted">{l.modules.length} modul · {l.modules.reduce((n, m) => n + m.lessons.length, 0)} materi · {l.session_count} sesi ({l.level_session_plans.length} berisi) · rubrik {l.level_competencies.length} kompetensi</span>
              </summary>
              <div className="mt-4 space-y-5">
                <section className="space-y-2">
                  <div className="flex items-center justify-between"><h3 className="font-semibold">Detail level</h3>{statusBtn("levels", l.id, l.status)}</div>
                  <LevelForm l={l} />
                </section>
                <section className="space-y-2">
                  <h3 className="font-semibold">Rencana sesi ({l.session_count} sesi)</h3>
                  <p className="text-xs text-muted">Template materi per pertemuan. Saat kelas dibuat, rencana ini disalin ke kelas dan bisa disesuaikan per kelas. Ubah jumlah sesi di Detail level.</p>
                  <SessionPlanEditor count={l.session_count} action={saveLevelSessionPlan} hidden={{ level_id: l.id }} topics={topics}
                    plans={l.level_session_plans.map((p): SessionPlan => ({ ...p, lesson_ids: [...p.level_session_plan_lessons].sort((a, b) => a.sort_order - b.sort_order).map((x) => x.lesson_id), topic_ids: p.level_session_plan_topics.map((x) => x.topic_id) }))}
                    lessons={[...l.modules].sort((a, b) => a.sort_order - b.sort_order).flatMap((m) => [...m.lessons].sort((a, b) => a.sort_order - b.sort_order).map((x) => ({ id: x.id, title: x.title, module: m.title, status: x.status })))} />
                </section>
                <section className="space-y-2">
                  <h3 className="font-semibold">Capaian & kriteria lulus</h3>
                  <p className="text-xs text-muted">Diuji langsung oleh pengajar per bidang. Bila diisi, peserta hanya lulus setelah semua capaian lulus. Kosongkan nama bidang untuk menghapus baris.</p>
                  <OutcomesForm levelId={l.id} items={l.outcomes} />
                </section>
                <section className="space-y-3 rounded-2xl bg-brand-soft/50 p-3 sm:p-4">
                  <h3 className="font-semibold">Rubrik penilaian</h3>
                  <ActionForm action={applyTemplate} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="level_id" value={l.id} />
                    <Field label="Pakai template"><select name="template_id" className={inputClass}>{tpls.map((t) => <option key={t.id} value={t.id}>{t.name}{t.is_system ? " (bawaan)" : ""}</option>)}</select></Field>
                    <Field label="Cara"><select name="mode" className={inputClass}><option value="replace">Ganti rubrik</option><option value="merge">Gabungkan</option></select></Field>
                    <SubmitButton variant="secondary">Terapkan</SubmitButton>
                  </ActionForm>
                  <RubricEditor action={saveLevelRubric} hidden={{ level_id: l.id }} comps={active} items={l.level_competencies} submit="Simpan rubrik level" />
                  {l.level_competencies.length > 0 && (
                    <details><summary className="cursor-pointer text-sm text-brand underline">Simpan rubrik ini sebagai template</summary>
                      <ActionForm action={saveRubricAsTemplate} className="mt-2 flex flex-wrap gap-2">
                        <input type="hidden" name="level_id" value={l.id} />
                        <input name="name" required placeholder="Nama template" className={`${inputClass} max-w-xs`} />
                        <input name="description" placeholder="Keterangan (opsional)" className={`${inputClass} max-w-sm`} />
                        <SubmitButton variant="secondary">Simpan template</SubmitButton>
                      </ActionForm>
                    </details>
                  )}
                </section>
                <section className="space-y-3">
                  <h3 className="font-semibold">Modul & materi</h3>
                  {l.modules.sort((a, b) => a.sort_order - b.sort_order).map((m) => <ModuleBlock key={m.id} m={m} />)}
                  <ActionForm action={saveModule} className="flex flex-wrap gap-2">
                    <input type="hidden" name="level_id" value={l.id} />
                    <input name="title" required placeholder="Judul modul baru" className={`${inputClass} max-w-sm`} />
                    <input name="sort_order" type="number" defaultValue={l.modules.length + 1} aria-label="Urutan" className={`${inputClass} w-24`} />
                    <SubmitButton variant="secondary">+ Modul</SubmitButton>
                  </ActionForm>
                </section>
              </div>
            </details>
          ))}

          <Card>
            <h3 className="mb-2 font-semibold">+ Kurikulum baru di {program.title}</h3>
            <LevelForm programId={program.id} nextNumber={((levels as Lvl[] | null) ?? []).reduce((n, l) => Math.max(n, l.number + 1), 0)} tpls={tpls} />
          </Card>
        </>}
      </div>
    </div>
  );
}

function ProgramForm({ p }: { p?: { id: string; slug: string; title: string; summary: string | null; description: string | null; sort_order: number; recitation_enabled: boolean | null } }) {
  return (
    <ActionForm action={saveProgram} className="mt-3 grid gap-2 sm:grid-cols-2">
      {p && <input type="hidden" name="id" value={p.id} />}
      <Field label="Nama program"><input name="title" required defaultValue={p?.title} className={inputClass} /></Field>
      <Field label="Slug URL" hint="huruf kecil-dan-minus, mis. tahsin-dewasa"><input name="slug" required pattern="[a-z0-9-]+" defaultValue={p?.slug} className={inputClass} /></Field>
      <Field label="Ringkasan (tampil di kartu)"><input name="summary" defaultValue={p?.summary ?? ""} className={inputClass} /></Field>
      <Field label="Urutan tampil"><input name="sort_order" type="number" defaultValue={p?.sort_order ?? 0} className={inputClass} /></Field>
      <Field label="Setoran rekaman" hint="Tugas rekam & setor hafalan untuk kelas program ini">
        <select name="recitation_enabled" defaultValue={p?.recitation_enabled == null ? "" : String(p.recitation_enabled)} className={inputClass}>
          <option value="">Ikuti pengaturan umum</option><option value="true">Aktif</option><option value="false">Nonaktif</option>
        </select>
      </Field>
      <div className="sm:col-span-2"><Field label="Deskripsi"><textarea name="description" rows={3} defaultValue={p?.description ?? ""} className={`${inputClass} py-2`} /></Field></div>
      <div><SubmitButton variant="secondary">{p ? "Simpan program" : "Buat program"}</SubmitButton></div>
    </ActionForm>
  );
}

function LevelForm({ l, programId, nextNumber, tpls }: { l?: Lvl; programId?: string; nextNumber?: number; tpls?: Tpl[] }) {
  return (
    <ActionForm action={saveLevel} className="grid gap-2 sm:grid-cols-4">
      {l ? <input type="hidden" name="id" value={l.id} /> : <input type="hidden" name="program_id" value={programId} />}
      <Field label="Jenis"><select name="track" defaultValue={l?.track ?? "standard"} className={inputClass}><option value="standard">Kurikulum standar</option><option value="special">Kelas khusus berjenjang</option></select></Field>
      <Field label="Segmen usia" hint="Kosong = semua"><select name="segment" defaultValue={l?.segment ?? ""} className={inputClass}><option value="">Semua usia</option>{FAMILY_ENABLED && <><option value="child">Anak 3–6</option><option value="minor">Remaja 13–17</option></>}<option value="adult">Dewasa 18+</option></select></Field>
      <Field label="No. urut" hint="Level N untuk kelas khusus"><input name="number" type="number" min={0} max={50} required defaultValue={l?.number ?? nextNumber} className={inputClass} /></Field>
      <Field label="Nama kurikulum"><input name="title" required defaultValue={l?.title} placeholder="Mis. Tahsin Dewasa · Pemula" className={inputClass} /></Field>
      <Field label="Durasi (minggu)"><input name="duration_weeks" type="number" min={1} max={52} defaultValue={l?.duration_weeks ?? 10} className={inputClass} /></Field>
      <Field label="Jumlah sesi" hint="Default kelas baru"><input name="session_count" type="number" min={1} max={60} defaultValue={l?.session_count ?? 8} className={inputClass} /></Field>
      <div className="sm:col-span-2"><Field label="Fokus belajar"><input name="focus" defaultValue={l?.focus ?? ""} className={inputClass} /></Field></div>
      <div className="sm:col-span-2"><Field label="Cocok untuk"><input name="typical_learner" defaultValue={l?.typical_learner ?? ""} className={inputClass} /></Field></div>
      {tpls && <div className="sm:col-span-2"><Field label="Rubrik awal"><select name="template_id" className={inputClass}><option value="">— kosong, atur nanti —</option>{tpls.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field></div>}
      <div className="self-end"><SubmitButton variant="secondary">{l ? "Simpan kurikulum" : "Buat kurikulum"}</SubmitButton></div>
    </ActionForm>
  );
}

function OutcomesForm({ levelId, items }: { levelId: string; items: Outcome[] }) {
  const rows: (Outcome | null)[] = [...items, null];
  return (
    <ActionForm action={saveLevelOutcomes} className="space-y-3">
      <input type="hidden" name="level_id" value={levelId} /><input type="hidden" name="rows" value={rows.length} />
      {rows.map((o, i) => (
        <fieldset key={o?.key ?? "baru"} className="grid gap-2 rounded-2xl border border-line p-3 sm:grid-cols-4">
          <legend className="px-1 text-xs font-semibold text-muted">{o ? `Bidang ${i + 1}` : "Tambah bidang"}</legend>
          <input type="hidden" name={`key:${i}`} value={o?.key ?? ""} />
          <Field label="Nama bidang"><input name={`title:${i}`} defaultValue={o?.title} className={inputClass} /></Field>
          <Field label="Cara uji"><select name={`method:${i}`} defaultValue={!o ? "count" : o.method === "target" ? "target" : o.practice ? "practice" : "count"} className={inputClass}><option value="count">Jumlah benar</option><option value="practice">Jumlah benar + praktik</option><option value="target">Target hafalan</option></select></Field>
          <Field label="Minimal benar"><input name={`min:${i}`} type="number" min={1} max={100} defaultValue={o?.min ?? 8} className={inputClass} /></Field>
          <Field label="Dari butir uji"><input name={`total:${i}`} type="number" min={1} max={100} defaultValue={o?.total ?? 10} className={inputClass} /></Field>
          <div className="sm:col-span-4"><Field label="Capaian"><textarea name={`outcome:${i}`} rows={2} defaultValue={o?.outcome} className={`${inputClass} py-2`} /></Field></div>
        </fieldset>
      ))}
      <SubmitButton variant="secondary">Simpan capaian</SubmitButton>
    </ActionForm>
  );
}

function ModuleBlock({ m }: { m: Mod }) {
  return (
    <div className="rounded-2xl border border-line p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">{m.title} <Badge tone={m.status === "published" ? "ok" : "neutral"}>{label(m.status)}</Badge></p>
        <div className="flex items-center gap-3">{statusBtn("modules", m.id, m.status)}</div>
      </div>
      <details className="mt-1"><summary className="cursor-pointer text-xs text-brand underline">Ubah modul</summary>
        <ActionForm action={saveModule} className="mt-2 flex flex-wrap gap-2">
          <input type="hidden" name="id" value={m.id} />
          <input name="title" required defaultValue={m.title} className={`${inputClass} max-w-sm`} />
          <input name="sort_order" type="number" defaultValue={m.sort_order} aria-label="Urutan" className={`${inputClass} w-24`} />
          <SubmitButton variant="secondary">Simpan</SubmitButton>
        </ActionForm>
      </details>
      <ul className="mt-2 divide-y divide-line">
        {m.lessons.sort((a, b) => a.sort_order - b.sort_order).map((ls) => (
          <li key={ls.id} className="py-2">
            <details>
              <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
                <span className="flex-1">{ls.title} <span className="text-muted">· {KINDS[ls.kind] ?? ls.kind} · {ls.est_minutes} mnt · v{ls.version}</span></span>
                <Badge tone={ls.status === "published" ? "ok" : ls.status === "in_review" ? "warn" : "neutral"}>{label(ls.status)}</Badge>
              </summary>
              <div className="mt-2 space-y-2">
                <ActionForm action={contentReview} className="flex flex-wrap gap-2 text-xs">
                  <input type="hidden" name="lesson_id" value={ls.id} />
                  {ls.status === "draft" && <button name="action" value="submit" className="rounded-lg border border-line px-2 py-1">Ajukan review</button>}
                  {ls.status === "in_review" && !ls.musyrif_reviewed_by && <span className="text-muted">Menunggu review musyrif</span>}
                  {ls.status === "in_review" && ls.musyrif_reviewed_by && <button name="action" value="board_approve" className="rounded-lg border border-line px-2 py-1">Setujui (Peninjau akhir)</button>}
                  {ls.status === "approved" && <button name="action" value="publish" className="rounded-lg bg-brand px-2 py-1 text-brand-ink">Terbitkan</button>}
                  {["approved", "published"].includes(ls.status) && <button name="action" value="revise" className="rounded-lg border border-line px-2 py-1">Revisi (versi baru)</button>}
                </ActionForm>
                {ls.status === "draft" ? <LessonForm ls={ls} /> : <p className="text-xs text-muted">Isi hanya bisa diubah saat draf. Pakai &quot;Revisi&quot; untuk membuat versi baru.</p>}
              </div>
            </details>
          </li>
        ))}
      </ul>
      <details className="mt-2"><summary className="cursor-pointer text-sm font-semibold text-brand">+ Materi baru</summary><LessonForm moduleId={m.id} nextOrder={m.lessons.length + 1} /></details>
    </div>
  );
}

function LessonForm({ ls, moduleId, nextOrder }: { ls?: Lesson; moduleId?: string; nextOrder?: number }) {
  return (
    <ActionForm action={saveLesson} className="mt-2 grid gap-2 sm:grid-cols-4">
      {ls ? <input type="hidden" name="id" value={ls.id} /> : <input type="hidden" name="module_id" value={moduleId} />}
      <div className="sm:col-span-2"><Field label="Judul materi"><input name="title" required defaultValue={ls?.title} className={inputClass} /></Field></div>
      <Field label="Jenis"><select name="kind" defaultValue={ls?.kind ?? "reading"} className={inputClass}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
      <Field label="Label sumber"><select name="label" defaultValue={ls?.label ?? "general_education"} className={inputClass}>{Object.entries(LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
      <div className="sm:col-span-4"><Field label="Isi materi (Markdown)"><textarea name="body_md" rows={4} defaultValue={ls?.body_md ?? ""} className={`${inputClass} py-2 font-mono text-sm`} /></Field></div>
      <Field label="Surah (opsional)"><input name="surah" type="number" min={1} max={114} defaultValue={ls?.quran_range?.surah ?? ""} className={inputClass} /></Field>
      <div className="grid grid-cols-2 gap-1"><Field label="Ayat dari"><input name="from" type="number" min={1} defaultValue={ls?.quran_range?.from ?? ""} className={inputClass} /></Field><Field label="s.d."><input name="to" type="number" min={1} defaultValue={ls?.quran_range?.to ?? ""} className={inputClass} /></Field></div>
      <div className="grid grid-cols-2 gap-1"><Field label="Menit"><input name="est_minutes" type="number" min={1} max={30} defaultValue={ls?.est_minutes ?? 7} className={inputClass} /></Field><Field label="Urutan"><input name="sort_order" type="number" defaultValue={ls?.sort_order ?? nextOrder} className={inputClass} /></Field></div>
      <label className="flex min-h-11 items-center gap-2 self-end text-sm"><input type="checkbox" name="is_required" defaultChecked={ls?.is_required ?? true} /> Wajib</label>
      <div><SubmitButton variant="secondary">{ls ? "Simpan materi" : "Buat materi"}</SubmitButton></div>
    </ActionForm>
  );
}

/** Editor rubrik: kompetensi terpilih tampil di atas sesuai urutan; centang = dipakai. */
function RubricEditor({ action, hidden, comps, items, submit }: {
  action: typeof saveLevelRubric; hidden: Record<string, string>; comps: Comp[]; items: LC[]; submit: string;
}) {
  const by = new Map(items.map((i) => [i.competency_id, i]));
  const ordered = [...comps].sort((a, b) => {
    const ia = by.get(a.id), ib = by.get(b.id);
    if (ia && ib) return ia.sort_order - ib.sort_order;
    if (ia || ib) return ia ? -1 : 1;
    return a.sort_order - b.sort_order;
  });
  return (
    <ActionForm action={action} className="space-y-2">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full min-w-[520px] text-sm">
          <thead className="bg-brand-soft text-left text-xs uppercase tracking-wide text-muted"><tr><th className="px-3 py-2">Dipakai</th><th className="px-3 py-2">Kompetensi</th><th className="px-3 py-2">Wajib lulus</th><th className="px-3 py-2">Skor min (1–4)</th></tr></thead>
          <tbody className="divide-y divide-line">
            {ordered.map((c) => {
              const it = by.get(c.id);
              return (
                <tr key={c.id} className="has-[:checked]:bg-brand-soft/40">
                  <td className="px-3 py-2"><input type="checkbox" name="competency" value={c.id} defaultChecked={!!it} aria-label={`Pakai ${c.name}`} /></td>
                  <td className="px-3 py-2"><span className="font-medium">{c.name}</span>{c.description && <span className="block text-xs text-muted">{c.description}</span>}</td>
                  <td className="px-3 py-2"><input type="checkbox" name={`req:${c.id}`} defaultChecked={it?.required ?? true} aria-label={`Wajib ${c.name}`} /></td>
                  <td className="px-3 py-2"><select name={`min:${c.id}`} defaultValue={it?.min_score ?? 3} className="rounded-lg border border-line bg-surface px-2 py-1">{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} · {SCALE[n]}</option>)}</select></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <SubmitButton variant="secondary">{submit}</SubmitButton>
    </ActionForm>
  );
}

// ---------------------------------------------------------------------------
function Competencies({ comps }: { comps: Comp[] }) {
  return (
    <div className="space-y-3">
      <Notice>Kompetensi adalah aspek yang dinilai pengajar saat mengoreksi rekaman (skala 1–4). Kompetensi yang sudah dipakai menilai tidak dihapus — nonaktifkan saja agar riwayat nilai tetap utuh.</Notice>
      {comps.map((c) => (
        <details key={c.id} className="rounded-2xl border border-line bg-surface p-4">
          <summary className="flex cursor-pointer flex-wrap items-center gap-2"><b>{c.name}</b><span className="font-mono text-xs text-muted">{c.code}</span>{!c.active && <Badge tone="warn">Nonaktif</Badge>}</summary>
          <CompetencyForm c={c} />
        </details>
      ))}
      <Card><h3 className="mb-1 font-semibold">+ Kompetensi baru</h3><CompetencyForm /></Card>
    </div>
  );
}

function CompetencyForm({ c }: { c?: Comp }) {
  return (
    <ActionForm action={saveCompetency} className="mt-3 grid gap-2 sm:grid-cols-4">
      {c && <input type="hidden" name="id" value={c.id} />}
      {!c && <Field label="Kode" hint="unik, mis. gharib"><input name="code" required pattern="[a-zA-Z0-9_ ]+" className={inputClass} /></Field>}
      <div className={c ? "sm:col-span-3" : "sm:col-span-2"}><Field label="Nama"><input name="name" required defaultValue={c?.name} className={inputClass} /></Field></div>
      <Field label="Urutan"><input name="sort_order" type="number" defaultValue={c?.sort_order ?? 10} className={inputClass} /></Field>
      <div className="sm:col-span-4"><Field label="Penjelasan untuk peserta (bahasa awam)"><input name="description" defaultValue={c?.description ?? ""} className={inputClass} /></Field></div>
      {[1, 2, 3, 4].map((n) => (
        <Field key={n} label={`Skor ${n} · ${SCALE[n]}`}><textarea name={`d${n}`} rows={2} defaultValue={c?.descriptors?.[String(n)] ?? ""} placeholder="Ciri bacaan di skor ini" className={`${inputClass} py-2 text-sm`} /></Field>
      ))}
      {c && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={c.active} /> Aktif (bisa dipilih di rubrik)</label>}
      <div className="sm:col-span-4"><SubmitButton variant="secondary">{c ? "Simpan kompetensi" : "Tambah kompetensi"}</SubmitButton></div>
    </ActionForm>
  );
}

// ---------------------------------------------------------------------------
function Templates({ comps, tpls }: { comps: Comp[]; tpls: Tpl[] }) {
  const active = comps.filter((c) => c.active);
  const name = new Map(comps.map((c) => [c.id, c.name]));
  return (
    <div className="space-y-3">
      <Notice>Template mempercepat penyusunan rubrik level. Template bawaan tidak bisa diubah — gunakan &quot;Duplikat&quot; untuk membuat versi sendiri.</Notice>
      {tpls.map((t) => (
        <div key={t.id} className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-semibold">{t.name} {t.is_system && <Badge>Bawaan</Badge>}</p>
              {t.description && <p className="text-sm text-muted">{t.description}</p>}
              <p className="mt-1 text-xs text-muted">{[...t.rubric_template_items].sort((a, b) => a.sort_order - b.sort_order).map((i) => `${name.get(i.competency_id)}${i.required ? ` ≥${i.min_score}` : " (opsional)"}`).join(" · ")}</p>
            </div>
            <div className="flex gap-3">
              <ActionForm action={duplicateTemplate} className="inline"><input type="hidden" name="id" value={t.id} /><button className="text-xs font-semibold text-brand underline">Duplikat</button></ActionForm>
              {!t.is_system && <ActionForm action={deleteTemplate} className="inline"><input type="hidden" name="id" value={t.id} /><button className="text-xs font-semibold text-danger underline">Hapus</button></ActionForm>}
            </div>
          </div>
          {!t.is_system && (
            <details className="mt-2"><summary className="cursor-pointer text-sm text-brand underline">Ubah template</summary>
              <TemplateForm t={t} comps={active} />
            </details>
          )}
        </div>
      ))}
      <Card><h3 className="mb-2 font-semibold">+ Template baru</h3><TemplateForm comps={active} /></Card>
    </div>
  );
}

function TemplateForm({ t, comps }: { t?: Tpl; comps: Comp[] }) {
  return (
    <div className="mt-2 space-y-2">
      <RubricEditorWithHead t={t} comps={comps} />
    </div>
  );
}

function RubricEditorWithHead({ t, comps }: { t?: Tpl; comps: Comp[] }) {
  const by = new Map((t?.rubric_template_items ?? []).map((i) => [i.competency_id, i]));
  return (
    <ActionForm action={saveTemplate} className="space-y-2">
      {t && <input type="hidden" name="id" value={t.id} />}
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="Nama template"><input name="name" required defaultValue={t?.name} className={inputClass} /></Field>
        <Field label="Keterangan"><input name="description" defaultValue={t?.description ?? ""} className={inputClass} /></Field>
      </div>
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[480px] text-sm">
          <thead className="bg-brand-soft text-left text-xs uppercase tracking-wide text-muted"><tr><th className="px-3 py-2">Dipakai</th><th className="px-3 py-2">Kompetensi</th><th className="px-3 py-2">Wajib</th><th className="px-3 py-2">Skor min</th></tr></thead>
          <tbody className="divide-y divide-line">
            {comps.map((c) => {
              const it = by.get(c.id);
              return (
                <tr key={c.id}>
                  <td className="px-3 py-2"><input type="checkbox" name="competency" value={c.id} defaultChecked={!!it} aria-label={`Pakai ${c.name}`} /></td>
                  <td className="px-3 py-2">{c.name}</td>
                  <td className="px-3 py-2"><input type="checkbox" name={`req:${c.id}`} defaultChecked={it?.required ?? true} aria-label={`Wajib ${c.name}`} /></td>
                  <td className="px-3 py-2"><select name={`min:${c.id}`} defaultValue={it?.min_score ?? 3} className="rounded-lg border border-line bg-surface px-2 py-1">{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} · {SCALE[n]}</option>)}</select></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <SubmitButton variant="secondary">{t ? "Simpan template" : "Buat template"}</SubmitButton>
    </ActionForm>
  );
}
