import Link from "next/link";
import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card } from "@/components/ui";
import { LessonMedia, MarkReadButton, QuizRunner } from "./lesson-client";
import { QuranViewer } from "@/components/quran-viewer";

const LABEL: Record<string, string> = {
  quran_text: "Teks Al-Qur'an", hadith_source: "Hadis / kutipan sumber", teacher_explanation: "Penjelasan pengajar", general_education: "Materi pendidikan umum",
};

export default async function LessonPage({ params, searchParams }: PageProps<"/belajar/lesson/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  await requireViewer();
  const sb = await createClient();
  const { data: l } = await sb.from("lessons").select("*, content_assets(id, kind, video_provider, video_ref, downloadable)").eq("id", id).eq("status", "published").maybeSingle();
  if (!l) notFound();
  const asset = l.content_assets as { id: string; kind: string; video_provider: string | null; video_ref: string | null; downloadable: boolean } | null;
  const range = l.quran_range as { surah: number; from: number; to: number } | null;
  const [{ data: ayahs }, { data: questions }] = await Promise.all([
    range ? sb.from("quran_ayahs").select("surah, ayah, text_ar, translit, translation_id, audio_path").eq("surah", range.surah).gte("ayah", range.from).lte("ayah", range.to).order("ayah") : Promise.resolve({ data: null }),
    l.quiz_id ? sb.from("quiz_questions").select("id, kind, prompt, prompt_ar, options, sort_order").eq("quiz_id", l.quiz_id).order("sort_order") : Promise.resolve({ data: null }),
  ]);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {typeof sp.kelas === "string" && <Link href={`/belajar/kelas/${sp.kelas}`} className="text-sm text-brand">← Kembali ke kelas</Link>}
      <div className="flex gap-1.5"><Badge>{LABEL[l.label]}</Badge><Badge>{l.est_minutes} menit</Badge></div>
      <h1 className="text-2xl font-bold">{l.title}</h1>
      {asset && (l.kind === "video" || l.kind === "audio") && (
        <LessonMedia lessonId={l.id} kind={l.kind} src={asset.video_provider === "mux" && asset.video_ref ? `https://stream.mux.com/${asset.video_ref}.m3u8` : `/api/media/konten/${asset.id}`} />
      )}
      {asset && l.kind === "pdf" && (
        <Card>
          <iframe src={`/api/media/konten/${asset.id}#toolbar=${asset.downloadable ? 1 : 0}`} className="h-[70vh] w-full rounded-xl" title={l.title} />
          {!asset.downloadable && <p className="mt-2 text-xs text-muted">Materi ini hanya dapat dibaca di platform.</p>}
        </Card>
      )}
      {ayahs && ayahs.length > 0 && <QuranViewer ayahs={ayahs} />}
      {l.body_md && <Card><div className="whitespace-pre-line leading-relaxed">{l.body_md}</div></Card>}
      {l.kind === "quiz" && questions && l.quiz_id && <QuizRunner quizId={l.quiz_id} lessonId={l.id} questions={questions as never} />}
      {(l.kind === "reading" || l.kind === "pdf" || l.kind === "quran_text") && <MarkReadButton lessonId={l.id} />}
    </div>
  );
}
