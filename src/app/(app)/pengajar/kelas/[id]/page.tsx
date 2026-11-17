import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Field, inputClass, PageHeader, Table, td } from "@/components/ui";
import type { Progress } from "@/components/progress";
import { addTeacherNote, assignExam, postAnnouncement } from "../../actions";

/** FR-ASM-05 gradebook (peserta × kompetensi, tren) + FR-TCH-03/04 daftar peserta & catatan + ujian level. */
export default async function GradebookPage({ params }: PageProps<"/pengajar/kelas/[id]">) {
  const { id } = await params;
  await requireRole("teacher", "musyrif", "admin");
  const sb = await createClient();
  const { data: c } = await sb.from("classes").select("id, title, level_id, levels(number, title)").eq("id", id).maybeSingle();
  if (!c) notFound();
  const [{ data: members }, { data: comps }, { data: exams }] = await Promise.all([
    sb.from("class_members").select("user_id, profiles:user_id(full_name)").eq("class_id", id).in("status", ["active", "completed"]),
    sb.from("level_competencies").select("competency_id, competencies(name, sort_order)").eq("level_id", c.level_id),
    sb.from("level_exams").select("learner_id, status, attempt").eq("class_id", id),
  ]);
  const rows = await Promise.all((members ?? []).map(async (m) => ({
    m, p: (await sb.rpc("fn_class_progress", { p_class: id, p_learner: m.user_id })).data as Progress,
  })));
  const compList = (comps ?? []).map((x) => ({ id: x.competency_id, ...(x.competencies as unknown as { name: string; sort_order: number }) })).sort((a, b) => a.sort_order - b.sort_order);

  return (
    <div className="space-y-5">
      <PageHeader title={c.title} subtitle="Gradebook: Keterlibatan dan Penguasaan ditampilkan terpisah." />
      <Table head={["Peserta", "Keterlibatan", "Penguasaan", ...compList.map((x) => x.name), "Ujian"]}>
        {rows.map(({ m, p }) => (
          <tr key={m.user_id}>
            <td className={td}>{(m.profiles as unknown as { full_name: string }).full_name}</td>
            <td className={td}>{p?.engagement.pct ?? "–"}%</td>
            <td className={td}>{p?.mastery.pct ?? "–"}%</td>
            {compList.map((x) => {
              const cc = p?.mastery.competencies.find((k) => k.competency_id === x.id);
              return <td key={x.id} className={td} title={cc?.trend.join(" → ")}>{cc?.score ?? "–"}</td>;
            })}
            <td className={td}>{exams?.filter((e) => e.learner_id === m.user_id).map((e) => `#${e.attempt} ${e.status}`).join(", ") || "–"}</td>
          </tr>
        ))}
      </Table>
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="mb-3 font-semibold">Tugaskan ujian level (munaqasyah)</h2>
          <ActionForm action={assignExam}>
            <input type="hidden" name="class_id" value={id} />
            <fieldset className="space-y-1">{members?.map((m) => <label key={m.user_id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="learner" value={m.user_id} /> {(m.profiles as unknown as { full_name: string }).full_name}</label>)}</fieldset>
            <Field label="Tenggat"><input name="due_at" type="datetime-local" required className={inputClass} /></Field>
            <Field label="Instruksi"><textarea name="instructions" rows={2} className={`${inputClass} py-2`} /></Field>
            <SubmitButton>Tugaskan</SubmitButton>
          </ActionForm>
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold">Catatan peserta</h2>
          <ActionForm action={addTeacherNote}>
            <input type="hidden" name="class_id" value={id} />
            <Field label="Peserta"><select name="learner_id" className={inputClass}>{members?.map((m) => <option key={m.user_id} value={m.user_id}>{(m.profiles as unknown as { full_name: string }).full_name}</option>)}</select></Field>
            <Field label="Catatan"><textarea name="body" required rows={3} className={`${inputClass} py-2`} /></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="shared" /> Bagikan ringkasan ke wali (peserta remaja)</label>
            <SubmitButton variant="secondary">Simpan</SubmitButton>
          </ActionForm>
        </Card>
      </div>
      <Card>
        <h2 className="mb-3 font-semibold">Pengumuman kelas</h2>
        <ActionForm action={postAnnouncement}>
          <input type="hidden" name="class_id" value={id} />
          <input name="title" required placeholder="Judul" className={inputClass} />
          <textarea name="body" required rows={2} placeholder="Isi pengumuman" className={`${inputClass} py-2`} />
          <SubmitButton variant="secondary">Kirim</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
