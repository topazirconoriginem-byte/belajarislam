import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, inputClass, PageHeader } from "@/components/ui";
import { updateSetting } from "../actions";

/** FR-ADM-05: kapasitas, SLA, pembatalan, retensi, aturan penugasan, bobot progres. Setiap perubahan diaudit. */
export default async function Pengaturan() {
  await requireRole("admin");
  const sb = await createClient();
  const { data: settings } = await sb.from("policy_settings").select("key, value, description, updated_at").order("key");
  return (
    <div className="space-y-4">
      <PageHeader title="Kebijakan" subtitle="Perubahan aturan penugasan sesama jenis memerlukan persetujuan Dewan Pembina (§5.5)." />
      {settings?.map((s) => (
        <Card key={s.key}>
          <ActionForm action={updateSetting} className="grid items-end gap-2 sm:grid-cols-[1fr_260px_auto]">
            <input type="hidden" name="key" value={s.key} />
            <div><p className="font-mono text-sm font-semibold">{s.key}</p><p className="text-xs text-muted">{s.description}</p></div>
            <input name="value" defaultValue={JSON.stringify(s.value)} className={`${inputClass} font-mono text-sm`} />
            <SubmitButton variant="secondary">Simpan</SubmitButton>
          </ActionForm>
        </Card>
      ))}
    </div>
  );
}
