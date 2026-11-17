import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Field, inputClass, PageHeader } from "@/components/ui";
import { scorePlacement } from "../../actions";

/** FR-PLC-02/03: penilaian tes penempatan dengan rubrik → level rekomendasi + catatan. */
export default async function PenempatanPage({ params }: PageProps<"/pengajar/penempatan/[id]">) {
  const { id } = await params;
  await requireRole("teacher", "musyrif");
  const sb = await createClient();
  const { data: t } = await sb.from("placement_tests").select("id, status, program_id, profiles:user_id(full_name), placement_recordings(id, duration_sec, placement_passages(title, text_ar, tier))").eq("id", id).maybeSingle();
  if (!t) notFound();
  const [{ data: levels }, { data: comps }] = await Promise.all([
    sb.from("levels").select("id, number, title").eq("program_id", t.program_id).order("number"),
    sb.from("competencies").select("id, name").order("sort_order"),
  ]);
  const recs = (t.placement_recordings as unknown as { id: string; placement_passages: { title: string; text_ar: string; tier: number } }[]).sort((a, b) => a.placement_passages.tier - b.placement_passages.tier);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={`Tes penempatan — ${(t.profiles as unknown as { full_name: string }).full_name}`} />
      {recs.map((r) => (
        <Card key={r.id}><h2 className="text-sm font-semibold">{r.placement_passages.title}</h2><p className="quran my-2 text-xl" lang="ar">{r.placement_passages.text_ar}</p>
          <audio controls preload="none" className="w-full" src={`/api/media/penempatan/${r.id}`} /></Card>
      ))}
      {t.status === "submitted" && (
        <Card>
          <ActionForm action={scorePlacement}>
            <input type="hidden" name="test_id" value={id} />
            <div className="grid gap-2 sm:grid-cols-2">
              {comps?.map((c) => (
                <Field key={c.id} label={c.name}><select name={`score:${c.id}`} className={inputClass}><option value="">—</option>{[1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}</select></Field>
              ))}
            </div>
            <Field label="Level rekomendasi"><select name="level_id" required className={inputClass}>{levels?.map((l) => <option key={l.id} value={l.id}>Level {l.number} — {l.title}</option>)}</select></Field>
            <Field label="Catatan untuk peserta"><textarea name="notes" rows={3} className={`${inputClass} py-2`} /></Field>
            <SubmitButton>Kirim hasil</SubmitButton>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
