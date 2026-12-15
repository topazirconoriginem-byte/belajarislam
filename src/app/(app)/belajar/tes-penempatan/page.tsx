import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { levelLabel } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { PlacementChat, type PlacementResult } from "./placement-chat";

/**
 * §5.6 / FR-PLC-01 (diperbarui 0027): tes penempatan percakapan — intake singkat lalu rekaman Surat Al-Fatihah
 * langsung di web. Hasilnya rekomendasi level & kelas dari pengajar.
 */
export default async function TesPenempatan({ searchParams }: PageProps<"/belajar/tes-penempatan">) {
  const v = await requireViewer();
  const sp = await searchParams;
  const sb = await createClient();

  const [{ data: programs }, { data: test }, { data: passage }, { data: src }, { data: retention }] = await Promise.all([
    sb.from("programs").select("id, slug").eq("status", "published").order("sort_order"),
    sb.from("placement_tests")
      .select("id, status, intake, placement_recordings(id), placement_results(notes, recommended_format, levels:recommended_level_id(number, title, track), classes:recommended_class_id(id, title))")
      .eq("user_id", v.userId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    sb.from("placement_passages").select("id").eq("code", "fatihah").maybeSingle(),
    sb.from("quran_sources").select("id, name, version, tashih_status").eq("is_default", true).maybeSingle(),
    sb.from("policy_settings").select("value").eq("key", "placement.audio_retention_days").maybeSingle(),
  ]);
  const program = programs?.find((p) => p.slug === "tahsin") ?? programs?.[0] ?? null;
  const { data: ayat } = src
    ? await sb.from("quran_ayahs").select("ayah, text_ar").eq("source_id", src.id).eq("surah", 1).order("ayah")
    : { data: null };

  const r = (test?.placement_results as unknown as { notes: string | null; recommended_format: string | null; levels: { number: number; title: string; track: string } | null; classes: { id: string; title: string } | null }[] | undefined)?.[0];
  const result: PlacementResult | null = r ? {
    level: levelLabel(r.levels), notes: r.notes,
    classId: r.classes?.id ?? null, classTitle: r.classes?.title ?? null, format: r.recommended_format,
  } : null;
  const firstName = v.profile.full_name.split(" ")[0];

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title="Tes Penempatan" subtitle="Kenalan singkat, lalu bacakan Surat Al-Fatihah. Pengajar mendengarkan dan merekomendasikan kelas yang pas untukmu." />
      <PlacementChat
        firstName={firstName}
        programId={program?.id ?? null}
        userId={v.userId}
        test={test ? { id: test.id, status: test.status, intake: (test.intake ?? null) as Record<string, string> | null, recorded: ((test.placement_recordings ?? []) as unknown[]).length > 0 } : null}
        passageId={passage?.id ?? null}
        ayat={(ayat ?? []).map((a) => ({ ayah: a.ayah, text: a.text_ar }))}
        sourceLabel={src ? `${src.name} (${src.version})${src.tashih_status === "terkonfirmasi_lpmq" ? "" : " — teks belum terkonfirmasi tashih"}` : null}
        result={result}
        retentionDays={Number(retention?.value ?? 7)}
        err={typeof sp.err === "string" ? sp.err : undefined}
      />
    </div>
  );
}
