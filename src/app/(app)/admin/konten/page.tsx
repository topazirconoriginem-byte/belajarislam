import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, Field, inputClass, PageHeader } from "@/components/ui";
import { label } from "@/lib/format";
import { contentReview, createContent, publishContainer, setLevelCompetencies } from "../actions";

/** FR-CLS-01 + §13.2: Draft → In Review → (musyrif) → (Dewan Pembina) Approved → Published → Archived. */
export default async function AdminKonten() {
  await requireRole("admin", "content_reviewer");
  const sb = await createClient();
  const [{ data: programs }, { data: comps }] = await Promise.all([
    sb.from("programs").select("id, title, status, levels(id, number, title, status, level_competencies(competency_id), modules(id, title, status, lessons(id, title, kind, status, version, musyrif_reviewed_by, board_approved_by)))").order("sort_order"),
    sb.from("competencies").select("id, name").order("sort_order"),
  ]);
  type Lesson = { id: string; title: string; kind: string; status: string; version: number; musyrif_reviewed_by: string | null; board_approved_by: string | null };
  type Mod = { id: string; title: string; status: string; lessons: Lesson[] };
  type Lvl = { id: string; number: number; title: string; status: string; level_competencies: { competency_id: string }[]; modules: Mod[] };
  const pubBtn = (table: string, id: string, status: string) => (
    <ActionForm action={publishContainer} className="inline">
      <input type="hidden" name="table" value={table} /><input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status === "published" ? "archived" : "published"} />
      <button className="text-xs text-brand underline">{status === "published" ? "Arsipkan" : "Terbitkan"}</button>
    </ActionForm>
  );

  return (
    <div className="space-y-5">
      <PageHeader title="Konten & Kurikulum" subtitle="Materi hanya terbit setelah review musyrif lalu Dewan Pembina. Materi terbit yang diubah menjadi versi baru." />
      {programs?.map((p) => (
        <Card key={p.id} className="space-y-3">
          <h2 className="font-bold">{p.title} <Badge>{label(p.status)}</Badge> {pubBtn("programs", p.id, p.status)}</h2>
          {(p.levels as Lvl[]).sort((a, b) => a.number - b.number).map((l) => (
            <details key={l.id} className="rounded-xl border border-line p-3">
              <summary className="cursor-pointer font-semibold">Level {l.number} — {l.title} <Badge>{label(l.status)}</Badge></summary>
              <div className="mt-2 space-y-3">
                {pubBtn("levels", l.id, l.status)}
                <ActionForm action={setLevelCompetencies} className="flex flex-wrap items-center gap-2 text-sm">
                  <input type="hidden" name="level_id" value={l.id} />
                  <span className="font-medium">Rubrik:</span>
                  {comps?.map((c) => <label key={c.id} className="flex items-center gap-1"><input type="checkbox" name="competency" value={c.id} defaultChecked={l.level_competencies.some((x) => x.competency_id === c.id)} />{c.name}</label>)}
                  <label>min <input name="min_score" type="number" min={1} max={4} defaultValue={3} className="w-12 rounded border border-line bg-surface px-1" /></label>
                  <SubmitButton variant="ghost">Simpan rubrik</SubmitButton>
                </ActionForm>
                {l.modules.map((m) => (
                  <div key={m.id} className="rounded-lg bg-brand-soft p-2">
                    <p className="text-sm font-semibold">{m.title} <Badge>{label(m.status)}</Badge> {pubBtn("modules", m.id, m.status)}</p>
                    <ul className="mt-1 space-y-1 text-sm">
                      {m.lessons.map((ls) => (
                        <li key={ls.id} className="flex flex-wrap items-center gap-2">
                          <span className="flex-1">{ls.title} <span className="text-muted">({ls.kind}, v{ls.version})</span></span>
                          <Badge tone={ls.status === "published" ? "ok" : "neutral"}>{label(ls.status)}</Badge>
                          <ActionForm action={contentReview} className="flex gap-1">
                            <input type="hidden" name="lesson_id" value={ls.id} />
                            {ls.status === "draft" && <button name="action" value="submit" className="rounded bg-surface px-2 py-0.5 text-xs">Ajukan review</button>}
                            {ls.status === "in_review" && ls.musyrif_reviewed_by && <button name="action" value="board_approve" className="rounded bg-surface px-2 py-0.5 text-xs">Setujui (Dewan)</button>}
                            {ls.status === "approved" && <button name="action" value="publish" className="rounded bg-surface px-2 py-0.5 text-xs">Terbitkan</button>}
                            {["approved", "published"].includes(ls.status) && <button name="action" value="revise" className="rounded bg-surface px-2 py-0.5 text-xs">Revisi (versi baru)</button>}
                          </ActionForm>
                        </li>
                      ))}
                    </ul>
                    <ActionForm action={createContent} className="mt-2 grid gap-2 sm:grid-cols-3">
                      <input type="hidden" name="entity" value="lesson" /><input type="hidden" name="module_id" value={m.id} />
                      <input name="title" required placeholder="Judul lesson" className={inputClass} />
                      <select name="kind" className={inputClass}>{["reading", "video", "audio", "pdf", "quran_text", "quiz"].map((k) => <option key={k}>{k}</option>)}</select>
                      <select name="label" className={inputClass}><option value="general_education">Pendidikan umum</option><option value="quran_text">Teks Al-Qur&apos;an</option><option value="hadith_source">Hadis/sumber</option><option value="teacher_explanation">Penjelasan pengajar</option></select>
                      <textarea name="body_md" placeholder="Isi materi (opsional)" className={`${inputClass} py-2 sm:col-span-3`} rows={2} />
                      <div className="grid grid-cols-3 gap-1 sm:col-span-2"><input name="surah" type="number" min={1} max={114} placeholder="Surah" className={inputClass} /><input name="from" type="number" min={1} placeholder="Ayat dari" className={inputClass} /><input name="to" type="number" min={1} placeholder="s.d." className={inputClass} /></div>
                      <SubmitButton variant="secondary">+ Lesson</SubmitButton>
                    </ActionForm>
                  </div>
                ))}
                <ActionForm action={createContent} className="flex gap-2">
                  <input type="hidden" name="entity" value="module" /><input type="hidden" name="level_id" value={l.id} />
                  <input name="title" required placeholder="Judul modul" className={inputClass} /><SubmitButton variant="secondary">+ Modul</SubmitButton>
                </ActionForm>
              </div>
            </details>
          ))}
          <ActionForm action={createContent} className="grid gap-2 sm:grid-cols-4">
            <input type="hidden" name="entity" value="level" /><input type="hidden" name="program_id" value={p.id} />
            <input name="number" type="number" min={0} max={20} required placeholder="No." className={inputClass} />
            <input name="title" required placeholder="Nama level" className={inputClass} />
            <input name="focus" placeholder="Fokus" className={inputClass} />
            <SubmitButton variant="secondary">+ Level</SubmitButton>
          </ActionForm>
        </Card>
      ))}
      <Card>
        <h2 className="mb-2 font-semibold">Program baru</h2>
        <ActionForm action={createContent} className="grid gap-2 sm:grid-cols-4">
          <input type="hidden" name="entity" value="program" />
          <Field label="Slug"><input name="slug" required pattern="[a-z0-9-]+" className={inputClass} /></Field>
          <Field label="Judul"><input name="title" required className={inputClass} /></Field>
          <Field label="Ringkasan"><input name="summary" className={inputClass} /></Field>
          <div className="self-end"><SubmitButton variant="secondary">Buat</SubmitButton></div>
        </ActionForm>
      </Card>
    </div>
  );
}
