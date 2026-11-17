import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { friendlyError } from "@/lib/errors";

/**
 * "Masuk Kelas" (FR-LIVE-03/04): link tidak pernah dirender di HTML. RPC memeriksa
 * keanggotaan & jendela waktu, mencatat LIVE_LINK_ACCESSED, lalu kita redirect.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/sesi/[id]/masuk">) {
  const { id } = await ctx.params;
  const sb = await createClient();
  const { data, error } = await sb.rpc("rpc_get_join_url", { p_session: id });
  if (error || !data) {
    const url = new URL("/belajar", req.url);
    url.searchParams.set("err", friendlyError(error));
    return NextResponse.redirect(url);
  }
  return NextResponse.redirect(data as string, { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
