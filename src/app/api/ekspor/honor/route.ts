import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** FR-HON-05: ekspor CSV honor yang disetujui untuk transfer massal. Hanya finance (RLS + cek peran). */
export async function GET() {
  const sb = await createClient();
  const { data: isFinance } = await sb.rpc("has_role", { p_role: "finance" });
  if (!isFinance) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { data } = await sb.from("honor_statements").select("id, period_month, total_idr, teacher_profiles(display_name)").eq("status", "approved");
  const esc = (s: unknown) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const rows = [["statement_id", "periode", "pengajar", "total_idr"], ...(data ?? []).map((s) => [s.id, s.period_month, (s.teacher_profiles as unknown as { display_name: string }).display_name, s.total_idr])];
  await sb.rpc("log_audit", { p_action: "HONOR_EXPORTED", p_entity: "honor_statements", p_entity_id: null, p_subject: null, p_metadata: { count: data?.length ?? 0 } });
  return new NextResponse(rows.map((r) => r.map(esc).join(",")).join("\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="honor-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" },
  });
}
