import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { verifyCallbackToken } from "@/lib/integrations/xendit";

/**
 * Webhook invoice Xendit (FR-PAY-03). Verifikasi x-callback-token, lalu svc_apply_payment
 * yang idempoten (event_key unik) — webhook yang dikirim ulang tidak menggandakan enrollment/kredit.
 */
export async function POST(req: Request) {
  if (!verifyCallbackToken(req.headers.get("x-callback-token"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const body = (await req.json()) as {
    id: string; external_id: string; status: string; paid_amount?: number; amount?: number;
    payment_method?: string; payment_channel?: string; updated?: string;
  };
  if (!body?.id || !body.status) return NextResponse.json({ error: "bad payload" }, { status: 400 });

  const supabase = createAdminClient();
  const { data, error } = await supabase.rpc("svc_apply_payment", {
    p_event_key: `${body.id}:${body.status}`,
    p_payload: body,
    p_gateway_ref: body.id,
    p_status: body.status,
    p_method: body.payment_method ?? null,
    p_channel: body.payment_channel ?? null,
    p_amount: Math.round(body.paid_amount ?? body.amount ?? 0),
  });
  if (error) {
    console.error("[xendit webhook]", error.message);
    return NextResponse.json({ error: "processing failed" }, { status: 500 }); // gateway akan mengirim ulang
  }
  return NextResponse.json({ result: data });
}
