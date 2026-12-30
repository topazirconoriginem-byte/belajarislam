import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, inputClass, PageHeader } from "@/components/ui";
import { cell, DataTable } from "@/components/data-table";
import { TableToolbar } from "@/components/table-toolbar";
import { FAMILY_ENABLED } from "@/lib/features";
import { fmtDate, label } from "@/lib/format";
import { parseTableParams } from "@/lib/table-params";
import { grantRole, setUserStatus, updateTeacher } from "../actions";

const ROLE_LABEL: Record<string, string> = {
  learner: "Peserta", guardian: "Wali", teacher: "Pengajar", musyrif: "Pengawas mutu (musyrif)", content_reviewer: "Reviewer konten",
  finance: "Keuangan (lama)", privacy_admin: "Admin privasi (lama)", admin: "Admin (termasuk keuangan & privasi)", super_admin: "Super admin",
};
const ROLES = Object.keys(ROLE_LABEL).filter((r) => FAMILY_ENABLED || r !== "guardian");
/** Keuangan & privasi sudah tercakup peran Admin (0027) — tidak ditawarkan lagi saat memberi peran. */
const GRANTABLE = ROLES.filter((r) => !["super_admin", "finance", "privacy_admin"].includes(r));
const STATUSES = ["active", ...(FAMILY_ENABLED ? ["pending_guardian"] : []), "suspended", "deactivated"];
const TYPES: Record<string, string> = { adult: "Dewasa", minor: "Remaja", guardian: "Wali", staff: "Staf" };
const TYPE_FILTER = Object.keys(TYPES).filter((t) => FAMILY_ENABLED || t === "adult" || t === "staff");

type Row = { id: string; full_name: string; email: string; account_type: string; learning_group: string | null; status: string; created_at: string; roles: string[]; total: number };

/** FR-ADM-01 & FR-TA-02: tabel pengguna (filter peran/status/tipe, cari, paginasi server-side) + kelola per baris. */
export default async function AdminPengguna({ searchParams }: PageProps<"/admin/pengguna">) {
  const v = await requireRole("admin");
  const sp = await searchParams;
  const p = parseTableParams(sp, {
    sortable: ["full_name", "email", "created_at"], defaultSort: "created_at",
    filters: { role: ROLES, status: STATUSES, type: TYPE_FILTER },
  });
  const sb = await createClient();
  const [{ data, error }, { data: musyrifs }] = await Promise.all([
    sb.rpc("rpc_admin_users", {
      p_q: p.q || null, p_role: p.filters.role ?? null, p_status: p.filters.status ?? null, p_account_type: p.filters.type ?? null,
      p_sort: p.sort, p_desc: p.desc, p_limit: p.size, p_offset: p.from,
    }),
    sb.from("user_roles").select("user_id, profiles!user_roles_user_id_fkey(full_name)").eq("role", "musyrif"),
  ]);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as Row[];
  const total = Number(rows[0]?.total ?? 0);
  const teacherIds = rows.filter((r) => r.roles.includes("teacher")).map((r) => r.id);
  const { data: teachers } = teacherIds.length
    ? await sb.from("teacher_profiles").select("user_id, status, supervisor_id, can_teach_minors, profile_verified_at").in("user_id", teacherIds)
    : { data: [] };
  const tBy = new Map((teachers ?? []).map((t) => [t.user_id, t]));
  // Akses data peserta oleh staf tercatat (§12.2)
  if (p.q) await sb.rpc("log_audit", { p_action: "STAFF_USER_SEARCH", p_entity: "profiles", p_entity_id: null, p_subject: null, p_metadata: { q: p.q } });

  return (
    <div className="space-y-4">
      <PageHeader title="Pengguna & Pengajar" subtitle={`${total} pengguna cocok`} />
      <TableToolbar placeholder="Cari nama atau email" filters={[
        { key: "role", label: "Peran", options: ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] })) },
        { key: "status", label: "Status", options: STATUSES.map((s) => ({ value: s, label: label(s) })) },
        { key: "type", label: "Tipe akun", options: TYPE_FILTER.map((value) => ({ value, label: TYPES[value] })) },
      ]} />
      <DataTable sp={sp} params={p} total={total} columns={[
        { key: "full_name", label: "Nama", sortable: true }, { key: "email", label: "Email", sortable: true },
        { key: "roles", label: "Peran" }, { key: "type", label: "Tipe · kelompok" }, { key: "status", label: "Status" },
        { key: "created_at", label: "Dibuat", sortable: true }, { key: "act", label: "", className: "w-24" },
      ]}>
        {rows.map((u) => {
          const t = tBy.get(u.id);
          return (
            <tr key={u.id}>
              <td className={`${cell} font-medium`}>{u.full_name}</td>
              <td className={`${cell} text-muted`}>{u.email}</td>
              <td className={cell}><div className="flex flex-wrap gap-1">{u.roles.length ? u.roles.map((r) => <Badge key={r}>{ROLE_LABEL[r] ?? r}</Badge>) : <span className="text-muted">Tanpa peran</span>}</div></td>
              <td className={cell}>{TYPES[u.account_type] ?? u.account_type}{u.learning_group && <span className="text-muted"> · {u.learning_group === "ikhwan" ? "laki-laki" : "perempuan"}</span>}</td>
              <td className={cell}><Badge tone={u.status === "active" ? "ok" : u.status === "suspended" ? "danger" : "warn"}>{label(u.status)}</Badge></td>
              <td className={`${cell} whitespace-nowrap text-muted`}>{fmtDate(u.created_at, v.profile.timezone)}</td>
              <td className={cell}>
                <details className="group relative">
                  <summary className="cursor-pointer list-none rounded-lg border border-line px-3 py-1 text-center text-xs font-semibold hover:bg-brand-soft">Kelola</summary>
                  <div className="absolute right-0 z-20 mt-1 w-80 space-y-3 rounded-2xl border border-line bg-surface p-4 shadow-xl">
                    <ActionForm action={setUserStatus} className="space-y-2">
                      <input type="hidden" name="user_id" value={u.id} />
                      <input type="hidden" name="status" value={u.status === "suspended" ? "active" : "suspended"} />
                      <input name="reason" placeholder="Alasan (wajib, tercatat di audit)" required className={inputClass} />
                      <SubmitButton variant={u.status === "suspended" ? "secondary" : "danger"} className="w-full">{u.status === "suspended" ? "Aktifkan kembali" : "Nonaktifkan akun"}</SubmitButton>
                    </ActionForm>
                    {GRANTABLE.some((r) => !u.roles.includes(r)) && (
                      <ActionForm action={grantRole} className="flex gap-2">
                        <input type="hidden" name="user_id" value={u.id} />
                        <select name="role" className={inputClass}>{GRANTABLE.filter((r) => !u.roles.includes(r)).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select>
                        <SubmitButton variant="secondary">Tambah</SubmitButton>
                      </ActionForm>
                    )}
                    {t && (
                      <ActionForm action={updateTeacher} className="space-y-2 rounded-xl bg-brand-soft p-3 text-sm">
                        <input type="hidden" name="user_id" value={u.id} />
                        <div className="font-semibold">Profil pengajar</div>
                        <select name="status" defaultValue={t.status} className={inputClass}>{["candidate", "training", "active", "on_leave", "inactive"].map((s) => <option key={s} value={s}>{({ candidate: "Kandidat", training: "Pelatihan", active: "Aktif", on_leave: "Cuti", inactive: "Tidak aktif" } as Record<string, string>)[s]}</option>)}</select>
                        <select name="supervisor_id" defaultValue={t.supervisor_id ?? ""} className={inputClass}><option value="">Pilih pengawas mutu</option>{musyrifs?.map((m) => <option key={m.user_id} value={m.user_id}>{(m.profiles as unknown as { full_name: string }).full_name}</option>)}</select>
                        <label className="flex items-center gap-2"><input type="checkbox" name="safeguarding" defaultChecked={t.can_teach_minors} /> Lulus safeguarding{FAMILY_ENABLED && " (boleh mengajar remaja)"}</label>
                        <label className="flex items-center gap-2"><input type="checkbox" name="verified" defaultChecked={!!t.profile_verified_at} /> Profil terverifikasi (tampil publik)</label>
                        <SubmitButton className="w-full">Simpan pengajar</SubmitButton>
                        <a href={`/admin/pengajar/${u.id}`} className="block text-center text-xs font-semibold text-brand underline">Profil, foto & kredensial</a>
                      </ActionForm>
                    )}
                  </div>
                </details>
              </td>
            </tr>
          );
        })}
      </DataTable>
    </div>
  );
}
