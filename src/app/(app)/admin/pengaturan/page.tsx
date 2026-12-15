import { hasRole, requireRole } from "@/lib/auth";
import { FAMILY_ENABLED } from "@/lib/features";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, inputClass, PageHeader } from "@/components/ui";
import { updateSetting } from "../actions";

/** Kebijakan khusus anak/remaja/wali: tidak relevan selama layanan keluarga nonaktif. */
const FAMILY_KEYS = /^segment\.|child|minor|guardian|teen/;

type Kind = "number" | "boolean" | "list" | "text" | "json";
const kindOf = (v: unknown): Kind =>
  typeof v === "number" ? "number" : typeof v === "boolean" ? "boolean" : typeof v === "string" ? "text"
  : Array.isArray(v) && v.every((x) => typeof x === "number") ? "list" : "json";

/** FR-ADM-05: kapasitas, SLA, pembatalan, retensi, aturan penugasan, bobot progres. Setiap perubahan diaudit. */
export default async function Pengaturan() {
  const v = await requireRole("admin");
  const isSuper = hasRole(v, "super_admin");
  const sb = await createClient();
  const { data: settings } = await sb.from("policy_settings").select("key, value, description, updated_at").order("key");
  const groups = new Map<string, NonNullable<typeof settings>>();
  for (const s of (settings ?? []).filter((x) => FAMILY_ENABLED || !FAMILY_KEYS.test(x.key))) {
    const g = s.key.split(".")[0];
    groups.set(g, [...(groups.get(g) ?? []), s]);
  }
  return (
    <div className="space-y-5">
      <PageHeader title="Kebijakan" subtitle="Perubahan aturan penugasan sesama jenis sebaiknya dikonsultasikan dengan tim peninjau materi (§5.5). Semua perubahan tercatat di audit log." />
      {[...groups].map(([g, items]) => (
        <Card key={g} className="space-y-1">
          <h2 className="mb-2 font-mono text-xs font-semibold uppercase tracking-wide text-muted">{g}</h2>
          <div className="divide-y divide-line">
            {items.map((s) => {
              const kind = kindOf(s.value);
              if (kind === "json" && !isSuper) {
                return (
                  <div key={s.key} className="grid gap-2 py-3 sm:grid-cols-[1fr_260px_auto]">
                    <div><p className="font-medium">{s.description}</p><p className="font-mono text-xs text-muted">{s.key}</p></div>
                    <code className="truncate rounded-lg bg-brand-soft px-2 py-2 text-xs">{JSON.stringify(s.value)}</code>
                    <span className="text-xs text-muted">Hanya super admin</span>
                  </div>
                );
              }
              return (
                <ActionForm key={s.key} action={updateSetting} className="grid items-center gap-2 py-3 sm:grid-cols-[1fr_260px_auto]">
                  <input type="hidden" name="key" value={s.key} />
                  <input type="hidden" name="format" value={kind} />
                  <div><p className="font-medium">{s.description}</p><p className="font-mono text-xs text-muted">{s.key}</p></div>
                  {kind === "boolean" ? (
                    <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="value" defaultChecked={s.value as boolean} /> Aktif</label>
                  ) : kind === "number" ? (
                    <input name="value" type="number" step="any" defaultValue={s.value as number} aria-label={s.key} className={inputClass} />
                  ) : kind === "list" ? (
                    <input name="value" defaultValue={(s.value as number[]).join(", ")} aria-label={`${s.key} (pisahkan koma)`} className={inputClass} />
                  ) : kind === "text" ? (
                    <input name="value" defaultValue={s.value as string} aria-label={s.key} className={inputClass} />
                  ) : (
                    <input name="value" defaultValue={JSON.stringify(s.value)} aria-label={`${s.key} (JSON)`} className={`${inputClass} font-mono text-sm`} />
                  )}
                  <SubmitButton variant="secondary">Simpan</SubmitButton>
                </ActionForm>
              );
            })}
          </div>
        </Card>
      ))}
    </div>
  );
}
