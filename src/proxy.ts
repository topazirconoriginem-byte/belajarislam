import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Proxy (Next 16; dulu middleware): menyegarkan sesi Supabase dan melindungi area privat.
 * Pemeriksaan peran detail tetap dilakukan di server (layout/aksi) dan di database (RLS/RPC).
 */
const PRIVATE_PREFIXES = ["/belajar", "/gabung", "/wali", "/pengajar", "/musyrif", "/admin", "/privasi", "/onboarding", "/mfa", "/pesan"];
// FR-ACC-09 menyebut admin, finance, musyrif, privacy admin (pengajar tidak termasuk).
const STAFF_PREFIXES = ["/musyrif", "/admin", "/privasi/admin"];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const path = request.nextUrl.pathname;

  if (!claims && PRIVATE_PREFIXES.some((p) => path.startsWith(p))) {
    const url = request.nextUrl.clone();
    url.pathname = "/masuk";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }

  // FR-ACC-09: MFA wajib untuk staf. Halaman staf memerlukan sesi aal2;
  // status staf dicek ulang di layout masing-masing.
  if (claims && STAFF_PREFIXES.some((p) => path.startsWith(p)) && claims.aal !== "aal2") {
    const url = request.nextUrl.clone();
    url.pathname = "/mfa";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/webhooks|api/cron|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2?)$).*)"],
};
