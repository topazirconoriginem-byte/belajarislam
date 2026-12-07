import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { fmtDate } from "@/lib/format";
import { Logo } from "@/components/icons";
import { CornerOrnament, Divider, PatternBg } from "@/components/motifs";

/** FR-CRT-01: sertifikat penyelesaian per level — nama, level, tanggal, pengajar, musyrif penyetuju, nomor unik + QR verifikasi. */
export default async function Sertifikat({ params }: PageProps<"/sertifikat/[nomor]">) {
  const { nomor } = await params;
  await requireViewer();
  const number = decodeURIComponent(nomor);
  const sb = await createClient();
  const { data: c } = await sb.from("certificates").select("*").eq("number", number).maybeSingle();
  if (!c) notFound();
  const verifyUrl = `${env.siteUrl()}/verifikasi/${encodeURIComponent(number)}`;
  const qr = await QRCode.toDataURL(verifyUrl, { margin: 1, width: 140 });
  return (
    <div className="mx-auto max-w-3xl">
      {/* Templat sertifikat (board §13): bingkai emas tipis, ornamen sudut, logo, pemisah nuqta. Siap cetak. */}
      <div className="relative overflow-hidden rounded-3xl border border-accent/50 bg-surface px-6 py-10 text-center shadow-sm sm:px-14 sm:py-14 print:shadow-none">
        <PatternBg fade="radial" className="opacity-50" />
        <div className="pointer-events-none absolute inset-3 rounded-2xl border-2 border-accent/30" aria-hidden />
        <CornerOrnament className="absolute left-5 top-5 text-accent" />
        <CornerOrnament className="absolute right-5 top-5 rotate-90 text-accent" />
        <CornerOrnament className="absolute bottom-5 right-5 rotate-180 text-accent" />
        <CornerOrnament className="absolute bottom-5 left-5 -rotate-90 text-accent" />
        <div className="relative">
          <Logo size={40} tone="default" className="mx-auto items-center" />
          <Divider className="mx-auto mt-6 max-w-xs" />
          <h1 className="mt-5 text-xl font-extrabold uppercase tracking-[0.14em] text-ink sm:text-2xl">Sertifikat Penyelesaian Level</h1>
          <p className="mt-8 text-sm text-muted">Diberikan kepada</p>
          <p className="mt-1 font-display text-3xl font-extrabold text-ink sm:text-4xl">{c.learner_name}</p>
          <p className="mt-5 text-ink-2">telah menyelesaikan <b className="text-ink">{c.program_title}</b></p>
          <p className="text-lg font-semibold text-brand">{c.level_title}</p>
          <p className="mt-2 text-sm text-muted">{fmtDate(c.issued_at)}</p>
          {c.revoked_at && <p className="mt-4 font-bold text-danger">DICABUT — {c.revoked_reason}</p>}
          <div className="mt-10 grid grid-cols-3 items-end gap-4 text-sm">
            <div><div className="border-t border-ink/20 pt-1.5 font-semibold">{c.teacher_name}</div><div className="text-xs text-muted">Pengajar</div></div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="QR verifikasi sertifikat" className="mx-auto h-28 w-28 rounded-lg bg-white p-1 ring-1 ring-line" />
            <div><div className="border-t border-ink/20 pt-1.5 font-semibold">{c.musyrif_name}</div><div className="text-xs text-muted">Pengajar senior (musyrif)</div></div>
          </div>
          <p className="mt-8 font-mono text-xs text-muted">No. {c.number}</p>
        </div>
      </div>
      <p className="mt-3 text-center text-sm text-muted print:hidden">Gunakan menu Cetak browser untuk menyimpan sebagai PDF.</p>
    </div>
  );
}
