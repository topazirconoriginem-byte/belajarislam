import { redirect } from "next/navigation";
import { FAMILY_ENABLED } from "@/lib/features";
import Link from "next/link";
import { requireViewer } from "@/lib/auth";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Notice, PageHeader } from "@/components/ui";
import { approveConsent } from "../actions";
import { GUARDIAN_CONSENT_VERSION } from "@/lib/constants";

/** Wali membuka tautan persetujuan dari email (FR-ACC-04/05). */
export default async function PersetujuanPage({ searchParams }: PageProps<"/wali/persetujuan">) {
  if (!FAMILY_ENABLED) redirect("/belajar");
  const v = await requireViewer();
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <PageHeader title="Persetujuan Orang Tua/Wali" />
      {!v.profile.phone_verified_at && <Notice tone="warn">Verifikasi nomor WhatsApp Anda dulu di <Link href="/wali" className="underline">Portal Wali</Link>, lalu buka kembali tautan ini.</Notice>}
      <Card className="space-y-3 text-sm">
        <p>Dengan menyetujui, Anda sebagai orang tua/wali sah mengizinkan pengelola platform ilmuone memproses data pribadi anak Anda (nama, tahun-bulan lahir, kelompok belajar, rekaman suara setoran, skor & catatan) untuk layanan belajar Al-Qur&apos;an, sesuai UU PDP Pasal 25 dan <Link href="/kebijakan/privasi" className="underline">Pemberitahuan Privasi</Link> versi {GUARDIAN_CONSENT_VERSION}.</p>
        <p>Anda dapat melihat jadwal, kehadiran, dan ringkasan progres, melakukan pembayaran, dan mencabut persetujuan kapan saja.</p>
        <ActionForm action={approveConsent}>
          <input type="hidden" name="token" value={token} />
          <label className="flex gap-2"><input type="checkbox" name="consent" required className="mt-1" /> Saya adalah orang tua/wali sah dan menyetujui pernyataan di atas.</label>
          <SubmitButton className="w-full">Setujui</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
