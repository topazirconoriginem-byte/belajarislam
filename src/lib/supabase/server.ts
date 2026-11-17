import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient as createSbClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { env } from "@/lib/env";

/** Klien per-request dengan sesi pengguna — RLS berlaku. */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(env.supabaseUrl(), env.supabasePublishableKey(), {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Dipanggil dari Server Component: proxy yang menyegarkan sesi.
        }
      },
    },
  });
}

/**
 * Klien service role — melewati RLS. HANYA untuk webhook, cron, pembuatan signed URL
 * setelah otorisasi dicek, dan fungsi svc_*. Jangan pernah diekspos ke klien.
 */
export function createAdminClient() {
  return createSbClient(env.supabaseUrl(), env.supabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
