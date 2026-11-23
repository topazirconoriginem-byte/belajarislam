import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { fmtDate } from "@/lib/format";

/** FR-CRT-01: syahadah per level — nama, level, tanggal, pengajar, musyrif penyetuju, nomor unik + QR verifikasi. */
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
      <div className="rounded-3xl border-4 border-double border-brand bg-surface p-8 text-center sm:p-12">
        <p className="quran !text-center text-3xl" lang="ar">شَهَادَة</p>
        <h1 className="mt-2 text-2xl font-bold tracking-wide text-brand">SERTIFIKAT PENYELESAIAN LEVEL</h1>
        <p className="mt-6 text-sm text-muted">Diberikan kepada</p>
        <p className="text-3xl font-bold">{c.learner_name}</p>
        <p className="mt-4">telah menyelesaikan <b>{c.program_title}</b></p>
        <p className="text-lg font-semibold">{c.level_title}</p>
        <p className="mt-2 text-sm text-muted">{fmtDate(c.issued_at)}</p>
        {c.revoked_at && <p className="mt-4 font-bold text-danger">DICABUT — {c.revoked_reason}</p>}
        <div className="mt-8 grid grid-cols-3 items-end gap-4 text-sm">
          <div><div className="border-t border-line pt-1">{c.teacher_name}</div><div className="text-xs text-muted">Pengajar</div></div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR verifikasi sertifikat" className="mx-auto h-28 w-28 rounded bg-white p-1" />
          <div><div className="border-t border-line pt-1">{c.musyrif_name}</div><div className="text-xs text-muted">Musyrif</div></div>
        </div>
        <p className="mt-6 font-mono text-xs text-muted">No. {c.number}</p>
      </div>
      <p className="mt-3 text-center text-sm text-muted print:hidden">Gunakan menu Cetak browser untuk menyimpan sebagai PDF.</p>
    </div>
  );
}
