import Link from "next/link";
import { requireViewer, hasRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, Field, inputClass, PageHeader } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { signOutEverywhere } from "@/app/(auth)/actions";
import { FAMILY_ENABLED } from "@/lib/features";
import { ReportForm } from "../wali/report-form";
import { createDataRequest, setConsent, updateNotifPrefs, updateProfile } from "./actions";

const KIND_LABEL: Record<string, string> = {
  privacy_notice: "Pemberitahuan Privasi", terms: "Syarat & Ketentuan", guardian_consent: "Persetujuan wali",
  marketing: "Pesan promosi", teen_recording_share: "Wali boleh mendengar rekaman setoran", session_recording: "Rekaman sesi",
};

/** Pusat Privasi: profil, persetujuan berversi, preferensi notifikasi, permintaan subjek data, sesi login, laporan safeguarding. */
export default async function PrivasiPage() {
  const v = await requireViewer({ allowIncomplete: true });
  const sb = await createClient();
  const [{ data: consents }, { data: requests }, { data: prefs }] = await Promise.all([
    sb.from("consent_records").select("kind, document_version, granted, method, created_at, granted_by_user_id").eq("subject_user_id", v.userId).order("created_at", { ascending: false }),
    sb.from("data_requests").select("id, kind, status, created_at, resolution").eq("requested_by", v.userId).order("created_at", { ascending: false }),
    sb.from("notification_preferences").select("email_enabled, whatsapp_enabled, marketing_opt_in").eq("user_id", v.userId).maybeSingle(),
  ]);
  const latest = (k: string) => consents?.find((c) => c.kind === k);
  const isMinor = v.profile.account_type === "minor";

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="Akun & Privasi" />
      <Card>
        <h2 className="mb-3 font-semibold">Profil</h2>
        <ActionForm action={updateProfile} className="grid gap-3 sm:grid-cols-2">
          <Field label="Nama"><input name="full_name" defaultValue={v.profile.full_name} required className={inputClass} /></Field>
          <Field label="Zona waktu"><select name="timezone" defaultValue={v.profile.timezone} className={inputClass}>
            {["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura", "Asia/Kuala_Lumpur", "Asia/Riyadh", "Europe/London"].map((z) => <option key={z}>{z}</option>)}</select></Field>
          <p className="text-xs text-muted sm:col-span-2">Tahun-bulan lahir & kelompok belajar hanya dapat dikoreksi melalui permintaan koreksi data di bawah.</p>
          <div><SubmitButton variant="secondary">Simpan</SubmitButton></div>
        </ActionForm>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">Persetujuan</h2>
        <ul className="space-y-1 text-sm">
          {["privacy_notice", "terms", "guardian_consent"].map((k) => latest(k) && (
            <li key={k} className="flex justify-between"><span>{KIND_LABEL[k]} (versi {latest(k)!.document_version})</span><Badge tone={latest(k)!.granted ? "ok" : "warn"}>{latest(k)!.granted ? "Disetujui" : "Dicabut"} · {fmtDateTime(latest(k)!.created_at, v.profile.timezone)}</Badge></li>
          ))}
        </ul>
        {/* FR-COM-06: promosi hanya dengan persetujuan terpisah, tidak dibundel */}
        {!isMinor && (
          <ActionForm action={setConsent} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-soft p-3 text-sm">
            <input type="hidden" name="kind" value="marketing" /><input type="hidden" name="granted" value={prefs?.marketing_opt_in ? "0" : "1"} />
            <span>Pesan promosi & info program: <b>{prefs?.marketing_opt_in ? "Aktif" : "Nonaktif"}</b></span>
            <SubmitButton variant="secondary">{prefs?.marketing_opt_in ? "Berhenti" : "Izinkan"}</SubmitButton>
          </ActionForm>
        )}
        {FAMILY_ENABLED && isMinor && (
          <ActionForm action={setConsent} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-soft p-3 text-sm">
            <input type="hidden" name="kind" value="teen_recording_share" /><input type="hidden" name="granted" value={latest("teen_recording_share")?.granted ? "0" : "1"} />
            <span>Wali boleh mendengar rekaman setoranku: <b>{latest("teen_recording_share")?.granted ? "Ya" : "Tidak"}</b></span>
            <SubmitButton variant="secondary">Ubah</SubmitButton>
          </ActionForm>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 font-semibold">Notifikasi</h2>
        <ActionForm action={updateNotifPrefs} className="flex flex-wrap items-center gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" name="email" defaultChecked={prefs?.email_enabled ?? true} /> Email</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="whatsapp" defaultChecked={prefs?.whatsapp_enabled ?? true} /> WhatsApp</label>
          <SubmitButton variant="secondary">Simpan</SubmitButton>
        </ActionForm>
      </Card>

      <Card>
        <h2 className="mb-1 font-semibold">Permintaan data pribadi</h2>
        <p className="mb-3 text-sm text-muted">Akses, koreksi, penghapusan, atau pencabutan persetujuan (UU PDP).</p>
        <ActionForm action={createDataRequest} className="grid gap-2 sm:grid-cols-[200px_1fr_auto]">
          <select name="kind" className={inputClass}><option value="access">Akses/salinan data</option><option value="correction">Koreksi data</option><option value="deletion">Penghapusan</option><option value="withdraw_consent">Cabut persetujuan</option></select>
          <input name="details" placeholder="Rincian" className={inputClass} />
          <SubmitButton>Kirim</SubmitButton>
        </ActionForm>
        <ul className="mt-3 space-y-1 text-sm">{requests?.map((r) => <li key={r.id} className="flex justify-between"><span>{r.kind} · {fmtDateTime(r.created_at, v.profile.timezone)}</span><Badge>{r.status}</Badge></li>)}</ul>
      </Card>

      <Card id="lapor">
        <h2 className="font-semibold">Laporkan kekhawatiran</h2>
        <p className="text-sm text-muted">Ke tim perlindungan ilmuone. {hasRole(v, "guardian") && <Link href="/wali#lapor" className="underline">Laporan terkait remaja Anda</Link>}</p>
        <ReportForm />
      </Card>

      <Card className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="font-semibold">Sesi login</h2><p className="text-sm text-muted">Keluar dari semua perangkat bila ponsel hilang atau dipinjam orang lain.</p></div>
        <form action={signOutEverywhere}><button className="min-h-11 rounded-xl border border-line px-4 text-sm font-semibold">Keluar dari semua perangkat</button></form>
      </Card>
      <p className="text-sm"><Link href="/atur-sandi" className="text-brand underline">Ubah kata sandi</Link></p>
    </div>
  );
}
