import Link from "next/link";
import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, buttonClass, Card, Notice } from "@/components/ui";
import { fmtDateTime, idr, label } from "@/lib/format";
import { adminContact } from "@/lib/contact";
import { PRIVATE_CREDITS_ENABLED } from "@/lib/features";
import { settingText } from "@/lib/settings";

/** FR-PAY-04: invoice / bukti bayar. */
export default async function Transaksi({ params, searchParams }: PageProps<"/belajar/transaksi/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const v = await requireViewer();
  const sb = await createClient();
  const { data: o } = await sb.from("orders").select("*, order_items(unit_price_idr, quantity, products(name, kind), classes(title)), payments(method, channel, created_at), beneficiary:beneficiary_id(full_name)").eq("id", id).maybeSingle();
  if (!o) notFound();
  const pay = (o.payments as { method: string; channel: string; created_at: string }[])[0];
  const manual = o.gateway === "manual";
  const privat = (o.order_items as { products: { kind: string } }[]).some((i) => i.products.kind === "private_credits");
  const isTrial = (o.order_items as { products: { kind: string } }[]).some((i) => i.products.kind === "trial");
  const instructions = manual && o.status === "pending" ? await settingText(sb, "payment.manual_instructions") : "";
  const contact = adminContact(`Bukti pembayaran ${o.number}`, `Assalamu'alaikum, saya ingin mengonfirmasi pembayaran pesanan ${o.number} sebesar ${idr(o.total_idr)}.`);
  return (
    <div className="mx-auto max-w-lg space-y-4 print:max-w-none">
      {sp.simulasi && o.status === "paid" && <Notice tone="info">Mode simulasi: pembayaran dilewati dan order dicatat lunas.</Notice>}
      {sp.gagal && o.status === "pending" && <Notice tone="warn">Pembayaran belum selesai. Anda dapat mencoba lagi.</Notice>}
      {o.status === "pending" && !manual && <Notice>Menunggu konfirmasi pembayaran… Halaman ini diperbarui setelah gateway mengonfirmasi.</Notice>}
      {o.status === "pending" && manual && (
        <Card className="space-y-2 print:hidden">
          <h2 className="font-semibold">Cara membayar</h2>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm">
            {instructions ? <li className="whitespace-pre-line">{instructions}</li> : <li>Hubungi admin lewat {contact.via} untuk mendapatkan nomor rekening.</li>}
            <li>Transfer tepat <b>{idr(o.total_idr)}</b>{o.expires_at && <> sebelum <b>{fmtDateTime(o.expires_at, v.profile.timezone)}</b></>}.</li>
            <li>Kirim bukti transfer ke admin. Statusnya berubah menjadi lunas setelah dikonfirmasi.</li>
          </ol>
        </Card>
      )}
      {o.status === "expired" && manual && <Notice tone="warn">Batas waktu pembayaran sudah lewat. Bila sudah transfer, kirim buktinya ke admin.</Notice>}
      {o.status === "paid" && isTrial && <Notice tone="ok">Pembayaran diterima dan jadwal trialmu sudah pasti.</Notice>}
      {o.status === "pending" && isTrial && <Notice>Jadwal trialmu kami simpan sampai batas pembayaran di atas.</Notice>}
      {o.status === "paid" && privat && !PRIVATE_CREDITS_ENABLED && <Notice tone="ok">Pembayaran diterima. Admin akan menentukan pengajar dan jadwal privatmu; kelasnya muncul di ruang belajar setelah dijadwalkan.</Notice>}
      <Card>
        <div className="flex items-center justify-between"><h1 className="text-xl font-bold">{o.status === "paid" ? "Bukti Pembayaran" : manual ? "Tagihan" : "Invoice"}</h1><Badge tone={o.status === "paid" ? "ok" : "warn"}>{label(o.status)}</Badge></div>
        <p className="font-mono text-sm text-muted">{o.number}</p>
        <dl className="mt-4 grid grid-cols-2 gap-y-1 text-sm">
          <dt className="text-muted">Peserta</dt><dd>{(o.beneficiary as unknown as { full_name: string }).full_name}</dd>
          <dt className="text-muted">Dibuat</dt><dd>{fmtDateTime(o.created_at, v.profile.timezone)}</dd>
          {o.paid_at && <><dt className="text-muted">Dibayar</dt><dd>{fmtDateTime(o.paid_at, v.profile.timezone)}</dd></>}
          {pay && <><dt className="text-muted">Metode</dt><dd>{pay.method === "MANUAL" ? "Transfer manual" : `${pay.method} ${pay.channel ?? ""}`}</dd></>}
        </dl>
        <ul className="mt-4 divide-y divide-line border-y border-line text-sm">
          {(o.order_items as { unit_price_idr: number; quantity: number; products: { name: string }; classes: { title: string } | null }[]).map((i, k) => (
            <li key={k} className="flex justify-between py-2"><span>{i.products.name}{i.classes && !isTrial && `, ${i.classes.title}`}</span><span>{idr(i.unit_price_idr * i.quantity)}</span></li>
          ))}
        </ul>
        <dl className="mt-2 grid grid-cols-2 text-sm">
          {o.discount_idr > o.trial_credit_idr && <><dt>Diskon</dt><dd className="text-right">−{idr(o.discount_idr - o.trial_credit_idr)}</dd></>}
          {o.trial_credit_idr > 0 && <><dt>Potongan trial</dt><dd className="text-right">−{idr(o.trial_credit_idr)}</dd></>}
          <dt className="font-bold">Total</dt><dd className="text-right font-bold">{idr(o.total_idr)}</dd>
        </dl>
      </Card>
      <div className="flex gap-2 print:hidden">
        {manual && ["pending", "expired"].includes(o.status) && <a href={contact.href} target="_blank" rel="noreferrer" className={buttonClass("cta")}>Kirim bukti via {contact.whatsapp ? "WhatsApp" : "email"}</a>}
        {o.status === "pending" && o.checkout_url && <a href={o.checkout_url} className={buttonClass("primary")}>Lanjutkan pembayaran</a>}
        {o.status === "paid" && <Link href={isTrial ? "/belajar/trial" : "/belajar"} className={buttonClass("primary")}>{isTrial ? "Lihat trialku" : "Ke ruang belajar"}</Link>}
      </div>
    </div>
  );
}
