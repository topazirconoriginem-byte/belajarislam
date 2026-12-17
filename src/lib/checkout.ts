import "server-only";
import { createAdminClient } from "@/lib/supabase/server";
import { createInvoice } from "@/lib/integrations/xendit";
import { env } from "@/lib/env";
import { isManualPayment, settingBool } from "@/lib/settings";

type Order = { id: string; number: string; total_idr: number; expires_at: string | null };

/** Arahkan order baru ke jalur bayarnya: gratis/simulasi langsung lunas, transfer manual, atau invoice gateway. */
export async function startPayment(order: Order, opts: { description: string; payerEmail: string | null }): Promise<{ url: string } | { error: string }> {
  const admin = createAdminClient();
  // Gratis (beasiswa/promo 100%) atau mode simulasi `payment.bypass` (0027): order langsung lunas tanpa gateway.
  const bypass = order.total_idr > 0 && await settingBool(admin, "payment.bypass", false);
  if (order.total_idr === 0 || bypass) {
    const ref = `${bypass ? "bypass" : "free"}-${order.id}`;
    await admin.from("orders").update({ gateway_ref: ref }).eq("id", order.id);
    await admin.rpc("svc_apply_payment", { p_event_key: ref, p_payload: { bypass }, p_gateway_ref: ref, p_status: "PAID", p_method: bypass ? "BYPASS" : "FREE", p_channel: null, p_amount: order.total_idr });
    return { url: `/belajar/transaksi/${order.id}${bypass ? "?simulasi=1" : ""}` };
  }
  // Pembayaran manual: tagihan menunggu konfirmasi admin (rpc_confirm_manual_payment)
  if (await isManualPayment(admin)) {
    await admin.from("orders").update({ gateway: "manual" }).eq("id", order.id);
    return { url: `/belajar/transaksi/${order.id}` };
  }
  try {
    const invoice = await createInvoice({
      externalId: order.id,
      amount: order.total_idr,
      payerEmail: opts.payerEmail ?? undefined,
      description: `${opts.description} (${order.number})`,
      successUrl: `${env.siteUrl()}/belajar/transaksi/${order.id}`,
      failureUrl: `${env.siteUrl()}/belajar/transaksi/${order.id}?gagal=1`,
      durationSeconds: Math.max(600, Math.floor((new Date(order.expires_at!).getTime() - Date.now()) / 1000)),
    });
    await admin.from("orders").update({ gateway_ref: invoice.id, checkout_url: invoice.invoiceUrl }).eq("id", order.id);
    return { url: invoice.invoiceUrl };
  } catch (e) {
    console.error(e);
    return { error: "Gateway pembayaran sedang bermasalah. Coba beberapa saat lagi." };
  }
}
