/** Variabel lingkungan. Mendukung nama dari integrasi Vercel–Supabase maupun kunci baru (publishable/secret). */
function req(name: string, ...fallbacks: (string | undefined)[]): string {
  const v = fallbacks.find((x) => x && x.length > 0);
  if (!v) throw new Error(`Variabel lingkungan ${name} belum diatur`);
  return v;
}

export const env = {
  supabaseUrl: () => req("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabasePublishableKey: () =>
    req("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  supabaseSecretKey: () => req("SUPABASE_SECRET_KEY", process.env.SUPABASE_SECRET_KEY, process.env.SUPABASE_SERVICE_ROLE_KEY),
  siteUrl: () =>
    process.env.NEXT_PUBLIC_SITE_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000"),
  cronSecret: () => req("CRON_SECRET", process.env.CRON_SECRET),
  xenditSecretKey: () => process.env.XENDIT_SECRET_KEY,
  xenditCallbackToken: () => process.env.XENDIT_CALLBACK_TOKEN,
  resendApiKey: () => process.env.RESEND_API_KEY,
  emailFrom: () => process.env.EMAIL_FROM ?? "ilmuone <noreply@nahwa.id>",
  whatsappApiUrl: () => process.env.WHATSAPP_API_URL,
  whatsappApiToken: () => process.env.WHATSAPP_API_TOKEN,
  /** Nomor admin resmi; env hanya untuk menggantinya. 6281200000000 = nomor contoh yang masih terpasang di env Vercel, diabaikan. */
  adminWhatsapp: () => {
    const n = process.env.NEXT_PUBLIC_ADMIN_WHATSAPP;
    return n && n !== "6281200000000" ? n : "6281295156161";
  },
  supportEmail: () => process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "ilmuone01@gmail.com",
};
