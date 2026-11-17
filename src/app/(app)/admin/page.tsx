import { nowMs } from "@/lib/format";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, PageHeader, Stat, Table, td } from "@/components/ui";

/** FR-RPT-01..03: funnel, operasional, belajar — agregat saja (FR-RPT-05). */
export default async function AdminReports({ searchParams }: PageProps<"/admin">) {
  await requireRole("admin");
  const sp = await searchParams;
  const days = Number(sp.hari ?? 30);
  const sb = await createClient();
  const from = new Date(nowMs() - days * 864e5).toISOString();
  const [{ data: funnel }, { data: ops }, { data: learning }, { data: revenue }] = await Promise.all([
    sb.rpc("rpc_report_funnel", { p_from: from, p_to: new Date().toISOString() }),
    sb.rpc("rpc_report_operations"),
    sb.rpc("rpc_report_learning"),
    sb.from("orders").select("total_idr").eq("status", "paid").gte("paid_at", from),
  ]);
  const f = (funnel ?? []) as { step: string; users: number }[];
  const o = ops as { fill_rate: number | null; not_met_pct: number | null; review_sla_pct: number | null; overdue_reviews: number } | null;
  const l = learning as { level_pass_first_try_pct: number | null; week4_retention_pct: number | null; certificates: number } | null;
  const rev = (revenue ?? []).reduce((a, r) => a + Number(r.total_idr), 0);
  const base = f[0]?.users || 0;

  return (
    <div className="space-y-6">
      <PageHeader title="Laporan" subtitle={`${days} hari terakhir`} />
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Fill rate kelas" value={o?.fill_rate != null ? `${o.fill_rate}%` : "–"} hint="Target ≥70%" />
        <Stat label="Kelas NOT_MET" value={o?.not_met_pct != null ? `${o.not_met_pct}%` : "–"} hint="Target ≤20%" />
        <Stat label="Koreksi dalam SLA" value={o?.review_sla_pct != null ? `${o.review_sla_pct}%` : "–"} hint="Target ≥90%" />
        <Stat label="Pendapatan" value={new Intl.NumberFormat("id-ID", { notation: "compact", style: "currency", currency: "IDR" }).format(rev)} />
        <Stat label="Retensi minggu ke-4" value={l?.week4_retention_pct != null ? `${l.week4_retention_pct}%` : "–"} hint="Target ≥60%" />
        <Stat label="Lulus percobaan pertama" value={l?.level_pass_first_try_pct != null ? `${l.level_pass_first_try_pct}%` : "–"} hint="Target ≥60%" />
        <Stat label="Syahadah terbit" value={l?.certificates ?? 0} />
        <Stat label="Setoran lewat SLA" value={o?.overdue_reviews ?? 0} />
      </div>
      <Card>
        <h2 className="mb-3 font-semibold">Funnel</h2>
        <Table head={["Tahap", "Pengguna", "Konversi dari daftar"]}>
          {f.map((s) => (
            <tr key={s.step}><td className={td}>{s.step}</td><td className={td}>{s.users}</td><td className={td}>{base ? `${Math.round((100 * s.users) / base)}%` : "–"}</td></tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
