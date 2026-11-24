import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Callback OAuth (Google) & tautan email (verifikasi, reset sandi) — PKCE code exchange. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const nextParam = url.searchParams.get("next") ?? "/onboarding";
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/onboarding";
  if (code) {
    const sb = await createClient();
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
    console.error("[auth] exchangeCodeForSession gagal:", error.message);
  }
  // Penyedia OAuth mengembalikan ?error=… (mis. pengguna membatalkan di layar Google)
  if (url.searchParams.get("error")) {
    console.error("[auth] OAuth error:", url.searchParams.get("error"), url.searchParams.get("error_description"));
    return NextResponse.redirect(new URL("/masuk?err=google", url.origin));
  }
  return NextResponse.redirect(new URL("/masuk?err=link", url.origin));
}
