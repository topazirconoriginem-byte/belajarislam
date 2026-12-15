import { NextResponse } from "next/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";

/**
 * Signed URL berumur pendek untuk aset privat (§14, AC "semua aset privat via signed URL").
 * Otorisasi diperiksa dengan klien pengguna (RLS / can_access_submission), baru kemudian
 * service role membuat URL bertanda tangan 120 detik.
 */
const TTL = 120;

export async function GET(_req: Request, ctx: RouteContext<"/api/media/[kind]/[id]">) {
  const { kind, id } = await ctx.params;
  const sb = await createClient();
  const { data: claims } = await sb.auth.getClaims();
  if (!claims?.claims) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let bucket: string | null = null;
  let path: string | null = null;

  if (kind === "setoran") {
    const { data: ok } = await sb.rpc("can_access_submission", { p_submission: id });
    if (!ok) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    const { data } = await sb.from("recitation_submissions").select("audio_path").eq("id", id).single();
    bucket = "recitations";
    path = data?.audio_path ?? null;
  } else if (kind === "anotasi") {
    const { data } = await sb.from("review_annotations").select("audio_path").eq("id", id).single(); // RLS: can_access_submission
    bucket = "review-audio";
    path = data?.audio_path ?? null;
  } else if (kind === "penempatan") {
    const { data } = await sb.from("placement_recordings").select("audio_path, purged_at").eq("id", id).single(); // RLS: pemilik/pengajar/musyrif
    bucket = "recitations";
    path = data && !data.purged_at ? data.audio_path : null; // sudah dihapus retensi 7 hari (0027)
  } else if (kind === "murattal") {
    // id = "<surah>-<ayah>"; hanya audio murattal berlisensi dari sumber default (§13.1)
    const [surah, ayah] = id.split("-").map(Number);
    const { data: src } = await sb.from("quran_sources").select("id").eq("is_default", true).maybeSingle();
    const { data } = src ? await sb.from("quran_ayahs").select("audio_path").eq("source_id", src.id).eq("surah", surah).eq("ayah", ayah).maybeSingle() : { data: null };
    bucket = "content";
    path = data?.audio_path ?? null;
  } else if (kind === "kredensial") {
    // RLS: admin, pengajar pemilik, atau musyrif pembinanya
    const { data } = await sb.from("teacher_certifications").select("document_path").eq("id", id).maybeSingle();
    bucket = "credentials";
    path = data?.document_path ?? null;
  } else if (kind === "konten") {
    const { data } = await sb.from("content_assets").select("storage_path").eq("id", id).single();
    bucket = "content";
    path = data?.storage_path ?? null;
  }
  if (!bucket || !path) return NextResponse.json({ error: "not found" }, { status: 404 });

  const { data: signed, error } = await createAdminClient().storage.from(bucket).createSignedUrl(path, TTL);
  if (error || !signed) return NextResponse.json({ error: "unavailable" }, { status: 404 });
  return NextResponse.redirect(signed.signedUrl, { headers: { "Cache-Control": "private, no-store" } });
}
