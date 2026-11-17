import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, inputClass, PageHeader } from "@/components/ui";
import { label } from "@/lib/format";
import { grantRole, setUserStatus, updateTeacher } from "../actions";

const ROLES = ["learner", "guardian", "teacher", "musyrif", "content_reviewer", "finance", "privacy_admin", "admin"];

/** FR-ADM-01 & FR-TA-02: cari pengguna, peran, status pengajar, verifikasi profil, safeguarding. */
export default async function AdminPengguna({ searchParams }: PageProps<"/admin/pengguna">) {
  await requireRole("admin");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const sb = await createClient();
  let query = sb.from("profiles").select("id, full_name, email, account_type, learning_group, status, user_roles!user_roles_user_id_fkey(role)").order("created_at", { ascending: false }).limit(50);
  if (q) query = query.or(`full_name.ilike.%${q.replace(/[%,()]/g, "")}%,email.ilike.%${q.replace(/[%,()]/g, "")}%`);
  const [{ data: users }, { data: teachers }, { data: musyrifs }] = await Promise.all([
    query,
    sb.from("teacher_profiles").select("user_id, display_name, status, supervisor_id, can_teach_minors, profile_verified_at"),
    sb.from("user_roles").select("user_id, profiles!user_roles_user_id_fkey(full_name)").eq("role", "musyrif"),
  ]);
  const tBy = new Map((teachers ?? []).map((t) => [t.user_id, t]));
  // Akses data peserta oleh staf tercatat (§12.2)
  if (q) await sb.rpc("log_audit", { p_action: "STAFF_USER_SEARCH", p_entity: "profiles", p_entity_id: null, p_subject: null, p_metadata: { q } });

  return (
    <div className="space-y-4">
      <PageHeader title="Pengguna & Pengajar" />
      <form className="flex gap-2"><input name="q" defaultValue={q} placeholder="Cari nama atau email" className={inputClass} /><button className="rounded-xl bg-brand px-4 text-sm font-semibold text-brand-ink">Cari</button></form>
      {users?.map((u) => {
        const t = tBy.get(u.id);
        const roles = (u.user_roles as { role: string }[]).map((r) => r.role);
        return (
          <Card key={u.id} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><b>{u.full_name}</b> <span className="text-sm text-muted">{u.email}</span>
                <div className="mt-1 flex flex-wrap gap-1"><Badge>{u.account_type}</Badge><Badge>{u.learning_group ?? "-"}</Badge><Badge tone={u.status === "active" ? "ok" : "warn"}>{label(u.status)}</Badge>{roles.map((r) => <Badge key={r} tone="warn">{r}</Badge>)}</div>
              </div>
              <ActionForm action={setUserStatus} className="flex gap-1">
                <input type="hidden" name="user_id" value={u.id} />
                <input type="hidden" name="status" value={u.status === "suspended" ? "active" : "suspended"} />
                <input name="reason" placeholder="alasan" required className="w-28 rounded-lg border border-line bg-surface px-2 text-xs" />
                <SubmitButton variant={u.status === "suspended" ? "secondary" : "danger"}>{u.status === "suspended" ? "Aktifkan" : "Nonaktifkan"}</SubmitButton>
              </ActionForm>
            </div>
            <ActionForm action={grantRole} className="flex gap-2">
              <input type="hidden" name="user_id" value={u.id} />
              <select name="role" className={`${inputClass} max-w-56`}>{ROLES.filter((r) => !roles.includes(r)).map((r) => <option key={r}>{r}</option>)}</select>
              <SubmitButton variant="secondary">Tambah peran</SubmitButton>
            </ActionForm>
            {t && (
              <ActionForm action={updateTeacher} className="grid gap-2 rounded-xl bg-brand-soft p-3 text-sm sm:grid-cols-4">
                <input type="hidden" name="user_id" value={u.id} />
                <select name="status" defaultValue={t.status} className={inputClass}>{["candidate", "training", "active", "on_leave", "inactive"].map((s) => <option key={s}>{s}</option>)}</select>
                <select name="supervisor_id" defaultValue={t.supervisor_id ?? ""} className={inputClass}><option value="">— musyrif —</option>{musyrifs?.map((m) => <option key={m.user_id} value={m.user_id}>{(m.profiles as unknown as { full_name: string }).full_name}</option>)}</select>
                <label className="flex items-center gap-2"><input type="checkbox" name="safeguarding" defaultChecked={t.can_teach_minors} /> Lulus safeguarding (boleh remaja)</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="verified" defaultChecked={!!t.profile_verified_at} /> Profil terverifikasi (tampil publik)</label>
                <div className="sm:col-span-4"><SubmitButton>Simpan pengajar</SubmitButton></div>
              </ActionForm>
            )}
          </Card>
        );
      })}
    </div>
  );
}
