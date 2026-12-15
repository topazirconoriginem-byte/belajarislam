import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Field, inputClass, Notice, PageHeader } from "@/components/ui";
import { fmtDateTime, levelLabel } from "@/lib/format";
import { scorePlacement } from "../../actions";

const INTAKE_LABEL: Record<string, string> = { pengalaman: "Pengalaman mengaji", tujuan: "Tujuan", waktu: "Waktu belajar" };

/**
 * FR-PLC-02/03 (diperbarui 0027): dengarkan rekaman (utama: Surat Al-Fatihah), baca jawaban percakapan pembuka,
 * nilai dengan rubrik → level rekomendasi + kelas rekomendasi (kelompok terbuka di level itu, atau privat).
 * Rekaman dihapus otomatis setelah masa retensi (`placement.audio_retention_days`).
 */
export default async function PenempatanPage({ params }: PageProps<"/pengajar/penempatan/[id]">) {
  const { id } = await params;
  await requireRole("teacher", "musyrif");
  const sb = await createClient();
  const { data: t } = await sb.from("placement_tests")
    .select("id, status, program_id, intake, submitted_at, profiles:user_id(full_name, learning_group), placement_recordings(id, duration_sec, created_at, purged_at, placement_passages(title, text_ar, tier, code))")
    .eq("id", id).maybeSingle();
  if (!t) notFound();
  const [{ data: levels }, { data: comps }, { data: classes }, { data: retention }] = await Promise.all([
    sb.from("levels").select("id, number, title, track, segment").eq("program_id", t.program_id).eq("status", "published").order("track", { ascending: false }).order("number"),
    sb.from("competencies").select("id, name").is("parent_id", null).order("sort_order"),
    sb.from("classes").select("id, title, level_id, levels(number, title, track, program_id)").eq("format", "group").in("status", ["open", "confirmed"]).order("starts_on"),
    sb.from("policy_settings").select("value").eq("key", "placement.audio_retention_days").maybeSingle(),
  ]);
  const days = Number(retention?.value ?? 7);
  const learner = t.profiles as unknown as { full_name: string; learning_group: string | null };
  const intake = (t.intake ?? {}) as Record<string, string>;
  const recs = (t.placement_recordings as unknown as { id: string; duration_sec: number | null; created_at: string; purged_at: string | null; placement_passages: { title: string; text_ar: string; tier: number; code: string | null } }[])
    .sort((a, b) => (a.placement_passages.code === "fatihah" ? -1 : 0) - (b.placement_passages.code === "fatihah" ? -1 : 0) || a.placement_passages.tier - b.placement_passages.tier);
  const progClasses = (classes ?? []).filter((c) => (c.levels as unknown as { program_id: string } | null)?.program_id === t.program_id);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={`Tes penempatan — ${learner.full_name}`} subtitle={t.submitted_at ? `Dikirim ${fmtDateTime(t.submitted_at)}` : undefined} />
      {Object.keys(intake).length > 0 && (
        <Card>
          <h2 className="text-sm font-semibold">Jawaban percakapan pembuka</h2>
          <dl className="mt-2 grid gap-1.5 text-sm">
            {Object.entries(intake).map(([k, val]) => (
              <div key={k} className="flex justify-between gap-4"><dt className="text-muted">{INTAKE_LABEL[k] ?? k}</dt><dd className="text-right font-medium">{val}</dd></div>
            ))}
          </dl>
        </Card>
      )}
      {recs.map((r) => (
        <Card key={r.id}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{r.placement_passages.title}</h2>
            {r.duration_sec != null && <span className="text-xs text-muted">{r.duration_sec} dtk</span>}
          </div>
          {r.placement_passages.code !== "fatihah" && <p className="quran my-2 text-xl" lang="ar">{r.placement_passages.text_ar}</p>}
          {r.purged_at
            ? <Notice>Rekaman sudah dihapus otomatis (retensi {days} hari).</Notice>
            : <audio controls preload="none" className="mt-2 w-full" src={`/api/media/penempatan/${r.id}`} />}
        </Card>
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
            <Field label="Level rekomendasi"><select name="level_id" required className={inputClass}>{levels?.map((l) => <option key={l.id} value={l.id}>{levelLabel(l)}</option>)}</select></Field>
            <Field label="Kelas rekomendasi" hint="Kelas kelompok harus sesuai level rekomendasi. Pilih privat bila peserta butuh pendampingan 1-on-1.">
              <select name="class_choice" className={inputClass} defaultValue="">
                <option value="">Biarkan peserta memilih sendiri</option>
                <option value="private">Kelas privat 1-on-1</option>
                {progClasses.map((c) => <option key={c.id} value={c.id}>{levelLabel(c.levels as unknown as { number: number; title: string; track: string })} · {c.title}</option>)}
              </select>
            </Field>
            <Field label="Catatan untuk peserta"><textarea name="notes" rows={3} className={`${inputClass} py-2`} placeholder="Mis. makhraj huruf ح & ع perlu dilatih; mad thabi'i sudah baik." /></Field>
            <SubmitButton>Kirim hasil & rekomendasi</SubmitButton>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
