import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Field, inputClass, Notice, PageHeader } from "@/components/ui";
import { requestGuardianConsent } from "../actions";

/** §6.3 alternatif: remaja mendaftar sendiri → akun PENDING_GUARDIAN sampai wali menyetujui. */
export default async function PersetujuanWali() {
  const v = await requireViewer();
  const sb = await createClient();
  const { data: pending } = await sb.from("guardian_links").select("invite_email, invite_expires_at").eq("minor_user_id", v.userId).eq("status", "pending").maybeSingle();
  if (v.profile.status !== "pending_guardian") return <Notice tone="ok">Akunmu sudah aktif. Selamat belajar!</Notice>;
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <PageHeader title="Persetujuan orang tua/wali" subtitle="Karena usiamu di bawah 18 tahun, orang tua/wali perlu menyetujui sebelum kamu bisa belajar." />
      {pending && <Notice>Permintaan sudah dikirim ke <b>{pending.invite_email}</b>. Kamu bisa mengirim ulang di bawah.</Notice>}
      <Card>
        <ActionForm action={requestGuardianConsent}>
          <Field label="Email orang tua/wali"><input name="guardian_email" type="email" required className={inputClass} /></Field>
          <Field label="Nomor WhatsApp wali (opsional)" hint="Format internasional, mis. +62812xxxx"><input name="guardian_phone" type="tel" pattern="^\+[1-9][0-9]{7,14}$" className={inputClass} /></Field>
          <SubmitButton className="w-full">Kirim permintaan</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
