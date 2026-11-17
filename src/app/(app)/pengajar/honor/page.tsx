import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/forms";
import { Badge, Card, Empty, inputClass, PageHeader, Table, td } from "@/components/ui";
import { fmtDate, idr, label } from "@/lib/format";
import { honorReview } from "../actions";

/** FR-TCH-05 / FR-HON-03: laporan honor bulanan & rincian; pengajar mengonfirmasi atau mempertanyakan. */
export default async function HonorPage() {
  const v = await requireRole("teacher");
  const sb = await createClient();
  const { data: sts } = await sb.from("honor_statements")
    .select("id, period_month, status, total_idr, teacher_note, honor_lines(kind, occurred_at, description, amount_idr), honor_adjustments(amount_idr, reason, approved_by)")
    .eq("teacher_id", v.userId).order("period_month", { ascending: false }).limit(6);
  return (
    <div className="space-y-4">
      <PageHeader title="Honor" />
      {!sts?.length && <Empty>Belum ada laporan honor.</Empty>}
      {sts?.map((s) => (
        <Card key={s.id} className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">{new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(new Date(s.period_month))}</h2>
            <span className="flex items-center gap-2"><Badge tone={s.status === "paid" ? "ok" : "neutral"}>{label(s.status)}</Badge><b>{idr(s.total_idr)}</b></span>
          </div>
          <Table head={["Tanggal", "Jenis", "Keterangan", "Nominal"]}>
            {(s.honor_lines as { kind: string; occurred_at: string; description: string; amount_idr: number }[]).map((l, i) => (
              <tr key={i}><td className={td}>{fmtDate(l.occurred_at, v.profile.timezone)}</td><td className={td}>{l.kind}</td><td className={td}>{l.description}</td><td className={td}>{idr(l.amount_idr)}</td></tr>
            ))}
            {(s.honor_adjustments as { amount_idr: number; reason: string; approved_by: string | null }[]).filter((a) => a.approved_by).map((a, i) => (
              <tr key={`a${i}`}><td className={td}>—</td><td className={td}>penyesuaian</td><td className={td}>{a.reason}</td><td className={td}>{idr(a.amount_idr)}</td></tr>
            ))}
          </Table>
          {s.status === "teacher_review" && (
            <ActionForm action={honorReview} className="flex flex-wrap gap-2">
              <input type="hidden" name="statement_id" value={s.id} />
              <input name="note" placeholder="Catatan (wajib bila mempertanyakan)" className={`${inputClass} max-w-md`} />
              <button name="to" value="approved" className="min-h-11 rounded-xl bg-brand px-4 text-sm font-semibold text-brand-ink">Sesuai</button>
              <button name="to" value="disputed" className="min-h-11 rounded-xl border border-line px-4 text-sm font-semibold">Pertanyakan</button>
            </ActionForm>
          )}
          {s.teacher_note && <p className="text-sm text-muted">Catatan: {s.teacher_note}</p>}
        </Card>
      ))}
    </div>
  );
}
