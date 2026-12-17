import Link from "next/link";
import { requireRole, hasRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, inputClass, PageHeader, Table, td } from "@/components/ui";
import { cell, DataTable } from "@/components/data-table";
import { TableToolbar } from "@/components/table-toolbar";
import { pickTab, Tabs } from "@/components/tabs";
import { fmtDateTime, idr, label } from "@/lib/format";
import { parseTableParams, safeLike } from "@/lib/table-params";
import { confirmManualPayment, decideRefund, executeRefund, generateHonor, honorAdjust, honorAdjustApprove, honorTransition, requestRefund } from "../actions";

/** FR-PAY-07/08 & FR-HON: transaksi, refund maker-checker, honor, produk, promo. */
export default async function Keuangan({ searchParams }: PageProps<"/admin/keuangan">) {
  const v = await requireRole("admin", "finance");
  const isFinance = hasRole(v, "finance");
  const sp = await searchParams;
  const tab = pickTab(sp.tab, ["transaksi", "refund", "honor"] as const, "transaksi");
  const ORDER_STATUSES = ["pending", "paid", "expired", "failed", "cancelled", "refunded", "partially_refunded"];
  const p = parseTableParams(sp, { sortable: ["created_at", "total_idr", "number"], defaultSort: "created_at", filters: { status: ORDER_STATUSES } });
  const sb = await createClient();
  let oq = sb.from("orders").select("id, number, status, total_idr, paid_at, created_at, beneficiary:beneficiary_id(full_name)", { count: "exact" })
    .order(p.sort, { ascending: !p.desc }).range(p.from, p.to);
  if (p.q) oq = oq.ilike("number", `%${safeLike(p.q)}%`);
  if (p.filters.status) oq = oq.eq("status", p.filters.status);
  const [{ data: orders, count: orderTotal }, { data: refunds }, { data: statements }] = await Promise.all([
    tab === "transaksi" ? oq : Promise.resolve({ data: [], count: 0 }),
    sb.from("refunds").select("id, amount_idr, reason, status, requested_by, created_at, orders(number), requester:requested_by(full_name)").order("created_at", { ascending: false }).limit(30),
    sb.from("honor_statements").select("id, period_month, status, total_idr, reviewed_at, teacher_note, teacher_profiles(display_name), honor_adjustments(id, amount_idr, reason, requested_by, approved_by)").order("period_month", { ascending: false }).limit(40),
  ]);
  const openRefunds = (refunds ?? []).filter((r) => ["requested", "approved"].includes(r.status)).length;
  const thisMonth = new Date().toISOString().slice(0, 7);

  return (
    <div className="space-y-6">
      <PageHeader title="Keuangan" subtitle={<>Paket, harga & promo diatur di <Link href="/admin/katalog?tab=harga" className="text-brand underline">Katalog</Link>.</>} />
      <Tabs base="/admin/keuangan" active={tab} tabs={[{ key: "transaksi", label: "Transaksi" }, { key: "refund", label: "Refund", badge: openRefunds }, { key: "honor", label: "Honor pengajar" }]} />
      {tab === "transaksi" && <>
        <TableToolbar placeholder="Cari no. order" filters={[{ key: "status", label: "Status", options: ORDER_STATUSES.map((s) => ({ value: s, label: label(s) })) }]} />
        <DataTable sp={sp} params={p} total={orderTotal ?? 0} columns={[
          { key: "number", label: "No.", sortable: true }, { key: "who", label: "Peserta" }, { key: "total_idr", label: "Total", sortable: true },
          { key: "status", label: "Status" }, { key: "created_at", label: "Dibuat", sortable: true }, { key: "act", label: "" },
        ]}>
          {orders?.map((o) => (
            <tr key={o.id}>
              <td className={cell}><Link href={`/belajar/transaksi/${o.id}`} className="font-mono text-brand underline">{o.number}</Link></td>
              <td className={cell}>{(o.beneficiary as unknown as { full_name: string }).full_name}</td>
              <td className={`${cell} tabular-nums`}>{idr(o.total_idr)}</td>
              <td className={cell}><Badge tone={o.status === "paid" ? "ok" : ["failed", "expired", "cancelled"].includes(o.status) ? "danger" : "neutral"}>{label(o.status)}</Badge></td>
              <td className={`${cell} whitespace-nowrap text-muted`}>{fmtDateTime(o.created_at, v.profile.timezone)}</td>
              <td className={cell}>{["pending", "expired"].includes(o.status) && (
                <details className="relative">
                  <summary className="cursor-pointer list-none rounded-lg border border-line px-3 py-1 text-xs font-semibold hover:bg-brand-soft">Konfirmasi bayar</summary>
                  <ActionForm action={confirmManualPayment} className="absolute right-0 z-20 mt-1 w-72 space-y-2 rounded-2xl border border-line bg-surface p-3 shadow-xl">
                    <input type="hidden" name="order_id" value={o.id} />
                    <p className="text-sm">Pastikan transfer <b>{idr(o.total_idr)}</b> sudah masuk rekening.</p>
                    <input name="note" placeholder="Catatan, mis. bank & jam transfer" aria-label="Catatan" className={inputClass} />
                    <SubmitButton className="w-full">Tandai lunas</SubmitButton>
                  </ActionForm>
                </details>
              )}{["paid", "partially_refunded"].includes(o.status) && (
                <details className="relative">
                  <summary className="cursor-pointer list-none rounded-lg border border-line px-3 py-1 text-xs font-semibold hover:bg-brand-soft">Ajukan refund</summary>
                  <ActionForm action={requestRefund} className="absolute right-0 z-20 mt-1 w-72 space-y-2 rounded-2xl border border-line bg-surface p-3 shadow-xl">
                    <input type="hidden" name="order_id" value={o.id} />
                    <input name="amount" type="number" defaultValue={o.total_idr} aria-label="Nominal" className={inputClass} />
                    <input name="reason" required placeholder="Alasan" className={inputClass} />
                    <SubmitButton variant="secondary" className="w-full">Ajukan (perlu persetujuan keuangan)</SubmitButton>
                  </ActionForm>
                </details>
              )}</td>
            </tr>
          ))}
        </DataTable>
      </>}

      {tab === "refund" &&       <Card>
        <h2 className="mb-1 font-semibold">Refund (maker-checker)</h2>
        <p className="mb-3 text-xs text-muted">Pengaju dan penyetuju harus dua orang berbeda.</p>
        <Table head={["Order", "Nominal", "Alasan", "Pengaju", "Status", "Aksi"]}>
          {refunds?.map((r) => (
            <tr key={r.id}>
              <td className={td}>{(r.orders as unknown as { number: string }).number}</td><td className={td}>{idr(r.amount_idr)}</td><td className={td}>{r.reason}</td>
              <td className={td}>{(r.requester as unknown as { full_name: string }).full_name}</td><td className={td}>{label(r.status)}</td>
              <td className={td}>
                {isFinance && r.status === "requested" && r.requested_by !== v.userId && (
                  <ActionForm action={decideRefund} className="flex gap-1"><input type="hidden" name="refund_id" value={r.id} />
                    <button name="approve" value="1" className="rounded bg-brand px-2 py-1 text-xs text-brand-ink">Setujui</button>
                    <button name="approve" value="0" className="rounded border border-line px-2 py-1 text-xs">Tolak</button></ActionForm>
                )}
                {isFinance && r.status === "approved" && <ActionForm action={executeRefund}><input type="hidden" name="refund_id" value={r.id} /><SubmitButton variant="ghost">Eksekusi di gateway</SubmitButton></ActionForm>}
              </td>
            </tr>
          ))}
        </Table>
      </Card>}

      {tab === "honor" && <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Honor pengajar</h2>
          <ActionForm action={generateHonor} className="flex gap-2"><input name="month" type="month" defaultValue={thisMonth} className={`${inputClass} max-w-44`} /><SubmitButton variant="secondary">Hitung draf</SubmitButton></ActionForm>
        </div>
        <Table head={["Periode", "Pengajar", "Total", "Status", "Aksi"]}>
          {statements?.map((s) => (
            <tr key={s.id}>
              <td className={td}>{s.period_month.slice(0, 7)}</td>
              <td className={td}>{(s.teacher_profiles as unknown as { display_name: string }).display_name}{s.teacher_note && <div className="text-xs text-danger">“{s.teacher_note}”</div>}</td>
              <td className={td}>{idr(s.total_idr)}</td>
              <td className={td}>{label(s.status)}{s.reviewed_at && s.status === "teacher_review" && <div className="text-xs text-ok">dikonfirmasi pengajar</div>}</td>
              <td className={td}>
                <ActionForm action={honorTransition} className="flex flex-wrap gap-1"><input type="hidden" name="statement_id" value={s.id} />
                  {s.status === "draft" && <button name="to" value="teacher_review" className="rounded border border-line px-2 py-1 text-xs">Kirim ke pengajar</button>}
                  {s.status === "disputed" && isFinance && <button name="to" value="draft" className="rounded border border-line px-2 py-1 text-xs">Kembalikan ke draf</button>}
                  {s.status === "teacher_review" && s.reviewed_at && isFinance && <button name="to" value="approved" className="rounded bg-brand px-2 py-1 text-xs text-brand-ink">Setujui</button>}
                  {s.status === "approved" && isFinance && <><input name="paid_ref" placeholder="ref transfer" className="w-24 rounded border border-line bg-surface px-1 text-xs" /><button name="to" value="paid" className="rounded bg-brand px-2 py-1 text-xs text-brand-ink">Tandai dibayar</button></>}
                </ActionForm>
                {["draft", "disputed"].includes(s.status) && (
                  <ActionForm action={honorAdjust} className="mt-1 flex gap-1"><input type="hidden" name="statement_id" value={s.id} />
                    <input name="amount" type="number" required placeholder="±Rp" className="w-20 rounded border border-line bg-surface px-1 text-xs" />
                    <input name="reason" required placeholder="alasan" className="w-24 rounded border border-line bg-surface px-1 text-xs" /><SubmitButton variant="ghost">Penyesuaian</SubmitButton></ActionForm>
                )}
                {(s.honor_adjustments as { id: string; amount_idr: number; reason: string; requested_by: string; approved_by: string | null }[]).filter((a) => !a.approved_by).map((a) => (
                  <ActionForm key={a.id} action={honorAdjustApprove} className="mt-1 text-xs"><input type="hidden" name="adjustment_id" value={a.id} />
                    {idr(a.amount_idr)} · {a.reason} {isFinance && a.requested_by !== v.userId && <button className="text-brand underline">setujui</button>}</ActionForm>
                ))}
              </td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-xs text-muted">Ekspor transfer massal: <Link href="/api/ekspor/honor" className="underline">CSV honor disetujui</Link></p>
      </Card>}
    </div>
  );
}
