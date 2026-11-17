import "server-only";
import { env } from "@/lib/env";

/**
 * Email transaksional (Resend) & WhatsApp Business API via penyedia resmi (BSP).
 * Tanpa kredensial (lokal), pesan hanya dicatat ke log.
 */
export async function sendEmail(to: string, subject: string, html: string) {
  const key = env.resendApiKey();
  if (!key) {
    console.info(`[email:dev] -> ${to} | ${subject}`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.emailFrom(), to, subject, html }),
  });
  if (!res.ok) throw new Error(`Email gagal ${res.status}: ${await res.text()}`);
}

/** Kirim template WhatsApp yang telah disetujui (FR-COM-05). Format payload Cloud API. */
export async function sendWhatsApp(toE164: string, template: string, params: string[]) {
  const url = env.whatsappApiUrl();
  if (!url) {
    console.info(`[whatsapp:dev] -> ${toE164} | ${template} | ${params.join(" / ")}`);
    return;
  }
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.whatsappApiToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: toE164.replace(/^\+/, ""),
      type: "template",
      template: {
        name: template,
        language: { code: "id" },
        components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }],
      },
    }),
  });
  if (!res.ok) throw new Error(`WhatsApp gagal ${res.status}: ${await res.text()}`);
}
