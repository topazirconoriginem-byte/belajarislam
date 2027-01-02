import { env } from "@/lib/env";

/** Kontak admin: WhatsApp bila nomornya sudah diatur, selain itu email resmi. */
export function adminContact(subject: string, message: string) {
  const wa = env.adminWhatsapp();
  const email = env.supportEmail();
  return wa
    ? { whatsapp: true, via: "WhatsApp", href: `https://wa.me/${wa}?text=${encodeURIComponent(message)}` }
    : { whatsapp: false, via: `email ${email}`, href: `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}` };
}
