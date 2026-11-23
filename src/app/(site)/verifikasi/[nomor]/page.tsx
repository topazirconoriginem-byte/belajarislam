import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui";
import { fmtDate } from "@/lib/format";

/** FR-CRT-02: verifikasi publik — HANYA validitas, nama, level, tanggal. */
export default async function VerifikasiPage({ params }: PageProps<"/verifikasi/[nomor]">) {
  const { nomor } = await params;
  const sb = await createClient();
  const { data } = await sb.rpc("rpc_verify_certificate", { p_number: decodeURIComponent(nomor) });
  const c = (data as { valid: boolean; learner_name: string; level_title: string; program_title: string; issued_at: string }[] | null)?.[0];
  return (
    <div className="mx-auto max-w-lg px-4 py-14">
      <Card className="text-center">
        <h1 className="text-xl font-bold">Verifikasi Sertifikat</h1>
        <p className="mt-1 font-mono text-sm text-muted">{decodeURIComponent(nomor)}</p>
        {!c ? (
          <p className="mt-6 font-semibold text-danger">Nomor tidak ditemukan.</p>
        ) : (
          <div className="mt-6 space-y-1">
            <p className={c.valid ? "text-lg font-bold text-ok" : "text-lg font-bold text-danger"}>{c.valid ? "✓ Valid" : "Dicabut"}</p>
            <p className="text-lg font-semibold">{c.learner_name}</p>
            <p>{c.program_title} — {c.level_title}</p>
            <p className="text-sm text-muted">Terbit {fmtDate(c.issued_at)}</p>
          </div>
        )}
      </Card>
    </div>
  );
}
