import { env } from "@/lib/env";

/** Kontak admin lewat WhatsApp. */
export function adminContact(message: string) {
  return { href: `https://wa.me/${env.adminWhatsapp()}?text=${encodeURIComponent(message)}` };
}
