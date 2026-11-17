import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Notice, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/forms";
import { label } from "@/lib/format";
import { startPlacement, submitPlacement } from "../actions";
import { PlacementRecorder } from "./placement-recorder";

/** §5.6 / FR-PLC-01: instruksi, cek mikrofon, rekam bacaan bertingkat. */
export default async function TesPenempatan({ searchParams }: PageProps<"/belajar/tes-penempatan">) {
  const v = await requireViewer();
  const sp = await searchParams;
  const sb = await createClient();
  const { data: program } = await sb.from("programs").select("id, title").eq("status", "published").order("sort_order").limit(1).maybeSingle();
  const { data: test } = await sb.from("placement_tests")
    .select("id, status, submitted_at, placement_results(notes, levels:recommended_level_id(number, title)), placement_recordings(passage_id)")
    .eq("user_id", v.userId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const { data: passages } = await sb.from("placement_passages").select("id, tier, title, text_ar, translit, translation_id, hint").order("tier").order("sort_order");
  const recorded = new Set(((test?.placement_recordings ?? []) as { passage_id: string }[]).map((r) => r.passage_id));

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title="Tes Penempatan" subtitle="Bacalah potongan berikut sesuai kemampuanmu. Berhenti saja bila sudah terlalu sulit — tidak apa-apa." />
      {typeof sp.err === "string" && <Notice tone="danger">{sp.err}</Notice>}
      {!test || (test.status !== "in_progress" && !program) ? null : null}
      {(!test || test.status === "scored") && program && (
        <Card>
          {test?.status === "scored" && (() => {
            const r = (test.placement_results as unknown as { notes: string | null; levels: { number: number; title: string } }[])[0];
            return <Notice tone="ok">Rekomendasi: <b>Level {r?.levels.number} — {r?.levels.title}</b>. {r?.notes} Kamu boleh memilih satu tingkat di bawahnya.</Notice>;
          })()}
          <ol className="my-4 list-decimal space-y-1 pl-5 text-sm">
            <li>Siapkan tempat tenang dan izinkan mikrofon.</li>
            <li>Rekam minimal 3 dari 5 potongan bacaan bertingkat.</li>
            <li>Pengajar menilai dengan rubrik dalam 48 jam.</li>
          </ol>
          <form action={startPlacement}><input type="hidden" name="program_id" value={program.id} /><SubmitButton>{test ? "Ulangi tes" : "Mulai tes"}</SubmitButton></form>
        </Card>
      )}
      {test?.status === "submitted" && <Notice>Tes terkirim — status: {label(test.status)}. Hasil dikirim lewat email/WhatsApp dalam 48 jam.</Notice>}
      {test?.status === "in_progress" && (
        <>
          {passages?.map((p) => (
            <Card key={p.id}>
              <div className="flex items-center justify-between"><h2 className="font-semibold">{p.title}</h2>{recorded.has(p.id) ? <Badge tone="ok">Terekam</Badge> : <Badge>Tingkat {p.tier}</Badge>}</div>
              <p className="quran my-3" lang="ar">{p.text_ar}</p>
              {p.translit && <p className="text-sm italic text-ink/80" lang="ar-Latn">{p.translit}</p>}
              {p.translation_id && <p className="mb-2 text-sm text-muted">Artinya: {p.translation_id}</p>}
              {p.hint && <p className="mb-2 text-xs text-muted">{p.hint}</p>}
              <PlacementRecorder testId={test.id} passageId={p.id} objectPath={`${v.userId}/placement/${test.id}-${p.id}`} />
            </Card>
          ))}
          <form action={submitPlacement}><input type="hidden" name="test_id" value={test.id} /><SubmitButton className="w-full">Kirim tes ({recorded.size} rekaman)</SubmitButton></form>
        </>
      )}
    </div>
  );
}
