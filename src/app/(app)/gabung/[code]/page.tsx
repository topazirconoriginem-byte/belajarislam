import Link from "next/link";
import { redirect } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { buttonClass, Card, Field, inputClass, Notice, PageHeader } from "@/components/ui";
import { fmtDate, groupLabel, segmentLabel, WEEKDAYS } from "@/lib/format";
import { FAMILY_ENABLED, PRIVATE_GROUP_ENABLED } from "@/lib/features";
import { joinByCode } from "./actions";

type Info = {
  class_id: string; title: string; client_name: string | null; teacher_name: string | null; segment: string; learning_group: string | null;
  schedule: { weekday: number; time: string }[] | null; schedule_timezone: string; starts_on: string | null; ends_on: string | null;
  session_count: number | null; seats_left: number; already: boolean;
};

/** Bergabung ke kelas privat (instansi/keluarga) dengan kode — tanpa pembayaran; kuota & kelayakan dicek di DB. */
export default async function GabungPage({ params }: PageProps<"/gabung/[code]">) {
  if (!PRIVATE_GROUP_ENABLED) redirect("/program");
  const { code } = await params;
  const v = await requireViewer();
  const sb = await createClient();
  const { data } = await sb.rpc("rpc_private_class_by_code", { p_code: code });
  const c = (data as Info[] | null)?.[0];
  const { data: kids } = await sb.from("guardian_links").select("minor_user_id, profiles:minor_user_id(full_name)")
    .eq("guardian_user_id", v.userId).eq("status", "active");

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <PageHeader title="Gabung kelas" subtitle={`Kode ${code.toUpperCase()}`} />
      {!c ? (
        <Notice tone="danger">Kode kelas tidak valid atau kelas sudah ditutup. Periksa kembali kode dari admin/penyelenggara.</Notice>
      ) : (
        <>
          <Card className="space-y-1">
            {c.client_name && <p className="text-sm font-semibold text-brand">{c.client_name}</p>}
            <h2 className="text-lg font-bold">{c.title}</h2>
            <p className="text-sm text-muted">{c.teacher_name} · {segmentLabel(c.segment)} · {groupLabel(c.learning_group)}</p>
            {!!c.schedule?.length && <p className="text-sm">{c.session_count ? `${c.session_count} sesi · ` : ""}setiap {c.schedule.map((s) => `${WEEKDAYS[s.weekday]} ${s.time}`).join(" & ")} WIB</p>}
            {c.starts_on && <p className="text-sm">Mulai {fmtDate(c.starts_on)}{c.ends_on ? ` – selesai ${fmtDate(c.ends_on)}` : ""}</p>}
            <p className="text-xs text-muted">Sisa kuota {c.seats_left}</p>
          </Card>
          {c.already ? (
            <Link href={`/belajar/kelas/${c.class_id}`} className={buttonClass("primary")}>Anda sudah terdaftar — buka kelas</Link>
          ) : c.seats_left <= 0 ? (
            <Notice tone="warn">Kuota kelas sudah penuh. Hubungi penyelenggara.</Notice>
          ) : (
            <ActionForm action={joinByCode} className="space-y-3">
              <input type="hidden" name="code" value={code} />
              {FAMILY_ENABLED && !!kids?.length && (
                <Field label="Daftarkan siapa?">
                  <select name="learner_id" className={inputClass}>
                    <option value="">Saya sendiri</option>
                    {kids.map((k) => <option key={k.minor_user_id} value={k.minor_user_id}>{(k.profiles as unknown as { full_name: string }).full_name}</option>)}
                  </select>
                </Field>
              )}
              <p className="text-xs text-muted">Tidak ada pembayaran di sini — biaya diatur penyelenggara. Data Anda hanya terlihat oleh pengajar & admin ilmuone.</p>
              <SubmitButton className="w-full">Gabung kelas</SubmitButton>
            </ActionForm>
          )}
        </>
      )}
    </div>
  );
}
