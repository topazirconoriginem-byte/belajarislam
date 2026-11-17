import "server-only";
import { timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

/**
 * Xendit Invoice API — gateway berizin BI; QRIS, Virtual Account, e-wallet, kartu (FR-PAY-02).
 * Tanpa XENDIT_SECRET_KEY (lokal/preview), checkout memakai mode simulasi.
 */
export type InvoiceInput = {
  externalId: string;
  amount: number;
  payerEmail?: string | null;
  description: string;
  successUrl: string;
  failureUrl: string;
  durationSeconds: number;
};

const auth = (key: string) => `Basic ${Buffer.from(`${key}:`).toString("base64")}`;

export const paymentsSimulated = () => !env.xenditSecretKey();

export async function createInvoice(input: InvoiceInput): Promise<{ id: string; invoiceUrl: string }> {
  const key = env.xenditSecretKey();
  if (!key) {
    return { id: `sim-${input.externalId}`, invoiceUrl: `${env.siteUrl()}/checkout/simulasi?order=${input.externalId}` };
  }
  const res = await fetch("https://api.xendit.co/v2/invoices", {
    method: "POST",
    headers: { Authorization: auth(key), "Content-Type": "application/json", "Idempotency-Key": input.externalId },
    body: JSON.stringify({
      external_id: input.externalId,
      amount: input.amount,
      payer_email: input.payerEmail ?? undefined,
      description: input.description,
      currency: "IDR",
      invoice_duration: input.durationSeconds,
      success_redirect_url: input.successUrl,
      failure_redirect_url: input.failureUrl,
    }),
  });
  if (!res.ok) throw new Error(`Xendit ${res.status}: ${await res.text()}`);
  const j = (await res.json()) as { id: string; invoice_url: string };
  return { id: j.id, invoiceUrl: j.invoice_url };
}

/** Verifikasi header x-callback-token (FR-PAY-03) secara constant-time. */
export function verifyCallbackToken(header: string | null): boolean {
  const expected = env.xenditCallbackToken();
  if (!expected || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function createRefund(invoiceId: string, amount: number, refundId: string) {
  const key = env.xenditSecretKey();
  if (!key || invoiceId.startsWith("sim-")) return { id: `sim-refund-${refundId}` };
  const res = await fetch("https://api.xendit.co/refunds", {
    method: "POST",
    headers: { Authorization: auth(key), "Content-Type": "application/json", "Idempotency-Key": `refund-${refundId}` },
    body: JSON.stringify({ invoice_id: invoiceId, amount, reason: "OTHERS" }),
  });
  if (!res.ok) throw new Error(`Xendit refund ${res.status}: ${await res.text()}`);
  return (await res.json()) as { id: string };
}
