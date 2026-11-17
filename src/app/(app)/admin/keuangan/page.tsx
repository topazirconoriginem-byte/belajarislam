import Link from "next/link";
import { requireRole, hasRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, inputClass, PageHeader, Table, td } from "@/components/ui";
import { fmtDateTime, idr, label } from "@/lib/format";
import { createProduct, createPromo, decideRefund, executeRefund, generateHonor, honorAdjust, honorAdjustApprove, honorTransition, requestRefund } from "../actions";

/** FR-PAY-07/08 & FR-HON: transaksi, refund maker-checker, honor, produk, promo. */
export default async function Keuangan({ searchParams }: PageProps<"/admin/keuangan">) {
  const v = await requireRole("admin", "finance");
  const isFinance = hasRole(v, "finance");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const sb = await createClient();
  let oq = sb.from("orders").select("id, number, status, total_idr, paid_at, created_at, beneficiary:beneficiary_id(full_name)").order("created_at", { ascending: false }).limit(30);
  if (q) oq = oq.ilike("number", `%${q.replace(/[%,()]/g, "")}%`);
  const [{ data: orders }, { data: refunds }, { data: statements }, { data: products }, { data: promos }] = await Promise.all([
    oq,
    sb.from("refunds").select("id, amount_idr, reason, status, requested_by, created_at, orders(number), requester:requested_by(full_name)").order("created_at", { ascending: false }).limit(30),
    sb.from("honor_statements").select("id, period_month, status, total_idr, reviewed_at, teacher_note, teacher_profiles(display_name), honor_adjustments(id, amount_idr, reason, requested_by, approved_by)").order("period_month", { ascending: false }).limit(40),
    sb.from("products").select("id, kind, name, credits, price_idr, active").eq("kind", "private_credits"),
    sb.from("promo_codes").select("code, percent_off, amount_off, used_count, quota, valid_until"),
  ]);
  const thisMonth = new Date().toISOString().slice(0, 7);

  return (
    <div className="space-y-6">
      <PageHeader title="Keuangan" />
      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Transaksi</h2>
          <form className="flex gap-2"><input name="q" defaultValue={q} placeholder="No. order" className={`${inputClass} max-w-48`} /><button className="rounded-xl border border-line px-3 text-sm">Cari</button></form></div>
        <Table head={["No.", "Peserta", "Total", "Status", "Refund"]}>
          {orders?.map((o) => (
            <tr key={o.id}>
              <td className={td}><Link href={`/belajar/transaksi/${o.id}`} className="font-mono text-brand underline">{o.number}</Link><div className="text-xs text-muted">{fmtDateTime(o.created_at, v.profile.timezone)}</div></td>
              <td className={td}>{(o.beneficiary as unknown as { full_name: string }).full_name}</td>
              <td className={td}>{idr(o.total_idr)}</td>
              <td className={td}><Badge tone={o.status === "paid" ? "ok" : "neutral"}>{label(o.status)}</Badge></td>
              <td className={td}>{["paid", "partially_refunded"].includes(o.status) && (
                <ActionForm action={requestRefund} className="flex gap-1"><input type="hidden" name="order_id" value={o.id} />
                  <input name="amount" type="number" defaultValue={o.total_idr} className="w-24 rounded-lg border border-line bg-surface px-2 text-xs" />
                  <input name="reason" required placeholder="alasan" className="w-24 rounded-lg border border-line bg-surface px-2 text-xs" />
                  <SubmitButton variant="ghost">Ajukan</SubmitButton></ActionForm>
              )}</td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card>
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
      </Card>

      <Card>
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
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="mb-2 font-semibold">Paket privat</h2>
          <ul className="mb-3 text-sm">{products?.map((p) => <li key={p.id}>{p.name} · {p.credits} sesi · {idr(p.price_idr)}</li>)}</ul>
          <ActionForm action={createProduct} className="grid grid-cols-2 gap-2">
            <input name="name" required placeholder="Nama paket" className={inputClass} /><input name="credits" type="number" required min={1} placeholder="Kredit" className={inputClass} />
            <input name="price_idr" type="number" required min={0} placeholder="Harga" className={inputClass} /><input name="validity_days" type="number" defaultValue={90} className={inputClass} />
            <SubmitButton variant="secondary">Tambah paket</SubmitButton>
          </ActionForm>
        </Card>
        <Card>
          <h2 className="mb-2 font-semibold">Kode promo</h2>
          <ul className="mb-3 text-sm">{promos?.map((p) => <li key={p.code} className="font-mono">{p.code} · {p.percent_off ? `${p.percent_off}%` : idr(p.amount_off ?? 0)} · {p.used_count}/{p.quota ?? "∞"}</li>)}</ul>
          <ActionForm action={createPromo} className="grid grid-cols-2 gap-2">
            <input name="code" required placeholder="KODE" className={inputClass} /><input name="percent_off" type="number" min={1} max={100} placeholder="% diskon" className={inputClass} />
            <input name="amount_off" type="number" min={1} placeholder="atau Rp" className={inputClass} /><input name="quota" type="number" min={1} placeholder="Kuota" className={inputClass} />
            <input name="valid_until" type="date" className={inputClass} /><SubmitButton variant="secondary">Buat</SubmitButton>
          </ActionForm>
        </Card>
      </div>
    </div>
  );
}
