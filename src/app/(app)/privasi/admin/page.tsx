import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, Empty, inputClass, PageHeader, Table, td } from "@/components/ui";
import { cell, DataTable } from "@/components/data-table";
import { TableToolbar } from "@/components/table-toolbar";
import { parseTableParams, safeLike } from "@/lib/table-params";
import { fmtDateTime , nowMs } from "@/lib/format";
import { handleDataRequest, handleSafeguarding } from "../actions";

/** Privacy Admin: antrian permintaan subjek data, safeguarding, audit log (baca saja), riwayat retensi. */
export default async function PrivacyAdmin({ searchParams }: PageProps<"/privasi/admin">) {
  const v = await requireRole("privacy_admin");
  const sp = await searchParams;
  const p = parseTableParams(sp, { sortable: ["occurred_at", "action"], defaultSort: "occurred_at" });
  const sb = await createClient();
  const tz = v.profile.timezone;
  let aq = sb.from("audit_events").select("id, occurred_at, actor_id, action, entity, entity_id, subject_id, metadata", { count: "exact" })
    .order(p.sort, { ascending: !p.desc }).range(p.from, p.to);
  if (p.q) aq = aq.ilike("action", `%${safeLike(p.q)}%`);
  const [{ data: requests }, { data: reports }, { data: audit, count: auditTotal }, { data: runs }, { data: officers }] = await Promise.all([
    sb.from("data_requests").select("id, kind, details, status, due_at, created_at, subject:user_id(full_name, email)").in("status", ["diterima", "diproses"]).order("due_at"),
    sb.from("safeguarding_reports").select("id, category, description, status, due_at, created_at, assigned_to, reporter:reporter_id(full_name)").neq("status", "selesai").order("due_at"),
    aq,
    sb.from("retention_runs").select("ran_at, category, purged").order("ran_at", { ascending: false }).limit(10),
    sb.from("user_roles").select("user_id, profiles!user_roles_user_id_fkey(full_name)").in("role", ["privacy_admin", "admin"]),
  ]);
  const now = nowMs();

  return (
    <div className="space-y-6">
      <PageHeader title="Privasi & Safeguarding" />
      <Card>
        <h2 className="mb-3 font-semibold">Laporan safeguarding</h2>
        {!reports?.length ? <Empty>Tidak ada laporan terbuka.</Empty> : reports.map((r) => (
          <div key={r.id} className="mb-3 rounded-xl border border-line p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span><Badge tone="danger">{r.category}</Badge> dari {(r.reporter as unknown as { full_name: string }).full_name} · {fmtDateTime(r.created_at, tz)}</span>
              <Badge tone={new Date(r.due_at).getTime() < now ? "danger" : "warn"}>Tenggat {fmtDateTime(r.due_at, tz)}</Badge>
            </div>
            <p className="mt-2 text-sm">{r.description}</p>
            <ActionForm action={handleSafeguarding} className="mt-2 grid gap-2 sm:grid-cols-4">
              <input type="hidden" name="id" value={r.id} />
              <select name="status" defaultValue={r.status} className={inputClass}>{["baru", "ditangani", "investigasi", "selesai"].map((s) => <option key={s}>{s}</option>)}</select>
              <select name="assigned_to" defaultValue={r.assigned_to ?? ""} className={inputClass}><option value="">Pilih petugas</option>{officers?.map((o) => <option key={o.user_id} value={o.user_id}>{(o.profiles as unknown as { full_name: string }).full_name}</option>)}</select>
              <input name="resolution" placeholder="Tindakan/resolusi" className={inputClass} />
              <SubmitButton variant="secondary">Simpan</SubmitButton>
            </ActionForm>
          </div>
        ))}
        <p className="text-xs text-muted">Bila menyangkut pengajar: nonaktifkan sementara lewat Admin → Pengguna selama investigasi (§11.3).</p>
      </Card>

      <Card>
        <h2 className="mb-3 font-semibold">Permintaan subjek data</h2>
        {!requests?.length ? <Empty>Tidak ada permintaan terbuka.</Empty> : (
          <Table head={["Subjek", "Jenis", "Rincian", "Tenggat", "Tindakan"]}>
            {requests.map((r) => (
              <tr key={r.id}>
                <td className={td}>{(r.subject as unknown as { full_name: string; email: string }).full_name}<div className="text-xs text-muted">{(r.subject as unknown as { email: string }).email}</div></td>
                <td className={td}>{r.kind}</td><td className={td}>{r.details}</td>
                <td className={td}><Badge tone={new Date(r.due_at).getTime() < now ? "danger" : "neutral"}>{fmtDateTime(r.due_at, tz)}</Badge></td>
                <td className={td}>
                  <ActionForm action={handleDataRequest} className="flex flex-wrap gap-1"><input type="hidden" name="id" value={r.id} />
                    <select name="status" defaultValue={r.status} className="rounded-lg border border-line bg-surface px-2 text-xs">{["diterima", "diproses", "selesai", "ditolak"].map((s) => <option key={s}>{s}</option>)}</select>
                    <input name="resolution" placeholder="resolusi" className="w-28 rounded-lg border border-line bg-surface px-2 text-xs" />
                    <SubmitButton variant="ghost">Simpan</SubmitButton></ActionForm>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 font-semibold">Audit log (append-only)</h2>
        <div className="space-y-3">
        <TableToolbar placeholder="Cari aksi, mis. LIVE_LINK_ACCESSED" />
        <DataTable sp={sp} params={p} total={auditTotal ?? 0} columns={[
          { key: "occurred_at", label: "Waktu", sortable: true }, { key: "action", label: "Aksi", sortable: true }, { key: "entity", label: "Entitas" },
          { key: "actor", label: "Aktor" }, { key: "subject", label: "Subjek" }, { key: "metadata", label: "Metadata" },
        ]}>
          {audit?.map((a) => (
            <tr key={a.id}>
              <td className={`${cell} whitespace-nowrap`}>{fmtDateTime(a.occurred_at, tz)}</td><td className={`${cell} font-mono text-xs`}>{a.action}</td>
              <td className={`${cell} text-xs`}>{a.entity} {a.entity_id?.slice(0, 8)}</td>
              <td className={`${cell} font-mono text-xs`}>{a.actor_id?.slice(0, 8) ?? "sistem"}</td><td className={`${cell} font-mono text-xs`}>{a.subject_id?.slice(0, 8)}</td>
              <td className={`${cell} max-w-xs truncate font-mono text-xs`} title={JSON.stringify(a.metadata)}>{JSON.stringify(a.metadata)}</td>
            </tr>
          ))}
        </DataTable>
        </div>
      </Card>

      <Card>
        <h2 className="mb-2 font-semibold">Riwayat job retensi</h2>
        <ul className="text-sm">{runs?.map((r, i) => <li key={i}>{fmtDateTime(r.ran_at, tz)} · {r.category} · {r.purged} rekaman dihapus</li>)}</ul>
        {!runs?.length && <p className="text-sm text-muted">Belum ada.</p>}
      </Card>
    </div>
  );
}
