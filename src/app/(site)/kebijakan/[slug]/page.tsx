import Link from "next/link";
import { notFound } from "next/navigation";
import { env } from "@/lib/env";
import { FAMILY_ENABLED } from "@/lib/features";
import { createClient } from "@/lib/supabase/server";

/**
 * FR-PUB-05: dokumen kebijakan. Isi resmi & berversi disimpan di tabel policy_documents
 * (diisi tim legal — checklist L3). Teks bawaan di bawah adalah ringkasan sementara.
 */
const MAP: Record<string, { kind: string; title: string; fallback: string }> = {
  privasi: { kind: "privacy_notice", title: "Pemberitahuan Privasi", fallback: `Kami mengumpulkan nama, email, WhatsApp (opsional${FAMILY_ENABLED ? " untuk dewasa, wajib untuk wali" : ""}), tahun & bulan lahir, kelompok belajar (hanya untuk penugasan pengajar & kelas), rekaman setoran, skor, catatan, dan data transaksi. Kami tidak mengumpulkan NIK, alamat lengkap, foto, lokasi presisi, atau data kesehatan. ${FAMILY_ENABLED ? "Data remaja diproses dengan persetujuan orang tua/wali (UU PDP Pasal 25). " : ""}Anda dapat meminta akses, koreksi, penghapusan, atau mencabut persetujuan melalui Pusat Privasi.` },
  syarat: { kind: "terms", title: "Syarat & Ketentuan", fallback: `ilmuone adalah platform belajar Al-Qur'an & Islam online. ${FAMILY_ENABLED ? "Akun mandiri untuk usia 13 tahun ke atas; peserta 13–17 tahun wajib dengan persetujuan wali; anak di bawah 13 tahun didaftarkan dan didampingi orang tua." : "Layanan saat ini untuk peserta usia 18 tahun ke atas."} Kontak dengan pengajar hanya melalui platform.` },
  refund: { kind: "terms", title: "Kebijakan Pembatalan & Refund", fallback: "Privat: jadwal dapat diganti bila kamu memberi tahu admin paling lambat 12 jam sebelum sesi. Bila pengajar berhalangan, sesi dijadwalkan ulang. Kelas kelompok yang tidak memenuhi kuota: penggabungan, jadwal ulang, atau refund penuh." },
  safeguarding: { kind: "terms", title: FAMILY_ENABLED ? "Kode Etik & Safeguarding" : "Kode Etik", fallback: `Pengajar dilarang meminta/menyimpan nomor pribadi, akun media sosial, atau foto peserta${FAMILY_ENABLED ? " remaja" : ""}. Semua komunikasi melalui platform dan dapat diaudit. Laporkan kekhawatiran lewat menu Akun, ditangani tim perlindungan ilmuone dalam 48 jam.` },
  kontak: { kind: "terms", title: "Kontak", fallback: `Email: ${env.supportEmail()}${env.adminWhatsapp() ? `\nWhatsApp: +${env.adminWhatsapp()}` : ""}\n\nLaporan kekhawatiran: lewat menu Akun.` },
};

export default async function KebijakanPage({ params }: PageProps<"/kebijakan/[slug]">) {
  const { slug } = await params;
  const meta = MAP[slug];
  if (!meta) notFound();
  const sb = await createClient();
  const { data: doc } = slug === "privasi" || slug === "syarat"
    ? await sb.from("policy_documents").select("title, version, body_md, published_at").eq("kind", meta.kind).not("published_at", "is", null).order("published_at", { ascending: false }).limit(1).maybeSingle()
    : { data: null };
  return (
    <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:px-8 lg:grid-cols-[240px_minmax(0,1fr)]">
      <nav aria-label="Dokumen kebijakan" className="lg:sticky lg:top-20 lg:self-start">
        <p className="mb-2 text-xs font-bold text-muted">Kebijakan</p>
        <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
          {Object.entries(MAP).map(([k, m]) => (
            <li key={k}><Link href={`/kebijakan/${k}`} className={`block rounded-xl px-3 py-1.5 text-sm ${k === slug ? "bg-brand text-brand-ink font-semibold" : "hover:bg-brand-soft"}`}>{m.title}</Link></li>
          ))}
        </ul>
      </nav>
      <article className="max-w-3xl rounded-3xl border border-line bg-surface p-5 sm:p-8">
        <h1 className="text-3xl font-bold">{doc?.title ?? meta.title}</h1>
        {doc && <p className="mt-1 text-sm text-muted">Versi {doc.version}</p>}
        <div className="mt-6 whitespace-pre-line leading-relaxed">{doc?.body_md ?? meta.fallback}</div>
      </article>
    </div>
  );
}
