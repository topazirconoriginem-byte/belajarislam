import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer, homeFor } from "@/lib/auth";
import { FAMILY_ENABLED } from "@/lib/features";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, inputClass } from "@/components/ui";
import { acknowledgePrivacyAfterSignup, completeOnboarding } from "../actions";

export default async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  const asGuardian = (await searchParams).sebagai === "wali";
  const v = await getViewer();
  if (!v) redirect("/masuk");
  const complete = !!v.profile.birth_year_month && !!v.profile.learning_group;

  if (complete) {
    const sb = await createClient();
    const { data: ack } = await sb.from("consent_records").select("id").eq("subject_user_id", v.userId).eq("kind", "privacy_notice").limit(1);
    if (ack?.length) redirect(v.profile.status === "pending_guardian" ? "/belajar/persetujuan-wali" : homeFor(v));
    return (
      <form action={acknowledgePrivacyAfterSignup} className="space-y-4">
        <h1 className="text-2xl font-bold">Ahlan wa sahlan, {v.profile.full_name.split(" ")[0]}!</h1>
        <p className="text-sm text-muted">Email terverifikasi. Konfirmasi sekali lagi bahwa Anda telah membaca Pemberitahuan Privasi.</p>
        <label className="flex gap-2 text-sm"><input type="checkbox" required className="mt-1" />
          <span>Saya telah membaca <Link href="/kebijakan/privasi" className="underline">Pemberitahuan Privasi</Link> dan <Link href="/kebijakan/syarat" className="underline">Syarat & Ketentuan</Link>.</span>
        </label>
        <SubmitButton variant="cta" className="w-full">Lanjutkan</SubmitButton>
      </form>
    );
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Lengkapi profil</h1>
      <p className="text-sm text-muted">Kami perlu tahun & bulan lahir (bukan tanggal lengkap) dan kelompok belajar untuk menyesuaikan layanan.</p>
      <ActionForm action={completeOnboarding}>
        <Field label="Nama lengkap"><input name="full_name" defaultValue={v.profile.full_name} required className={inputClass} /></Field>
        <Field label="Tahun & bulan lahir" hint="Format YYYY-MM, mis. 1995-04"><input name="birth_ym" type="month" required className={inputClass} /></Field>
        <fieldset className="grid grid-cols-2 gap-2">
          <legend className="mb-1.5 text-sm font-medium">Jenis kelamin (untuk pengajar & kelas sesama jenis)</legend>
          {(["ikhwan", "akhwat"] as const).map((g) => (
            <label key={g} className="flex min-h-11 items-center gap-2 rounded-xl border border-line px-3"><input type="radio" name="learning_group" value={g} required /> {g === "ikhwan" ? "Laki-laki" : "Perempuan"}</label>
          ))}
        </fieldset>
        <Field label="Zona waktu">
          <select name="timezone" className={inputClass} defaultValue="Asia/Jakarta">
            <option value="Asia/Jakarta">WIB</option><option value="Asia/Makassar">WITA</option><option value="Asia/Jayapura">WIT</option>
            <option value="Asia/Kuala_Lumpur">Malaysia/Singapura</option><option value="Asia/Riyadh">Arab Saudi</option><option value="Europe/London">Eropa (London)</option>
          </select>
        </Field>
        {FAMILY_ENABLED && <label className="flex gap-2 text-sm"><input type="checkbox" name="as_guardian" defaultChecked={asGuardian} className="mt-1" /> Saya mendaftar sebagai orang tua/wali untuk remaja</label>}
        <label className="flex gap-2 text-sm"><input type="checkbox" name="privacy" required className="mt-1" />
          <span>Saya telah membaca <Link href="/kebijakan/privasi" className="underline">Pemberitahuan Privasi</Link> dan menyetujui <Link href="/kebijakan/syarat" className="underline">S&K</Link>.</span>
        </label>
        <SubmitButton variant="cta" className="w-full">Simpan</SubmitButton>
      </ActionForm>
    </div>
  );
}
