import { redirect } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { paymentsSimulated } from "@/lib/integrations/xendit";
import { Card, Notice } from "@/components/ui";
import { SubmitButton } from "@/components/forms";
import { idr } from "@/lib/format";
import { isManualPayment } from "@/lib/settings";
import { simulatePayment } from "../../belajar/actions";

/** Halaman pembayaran simulasi — hanya aktif bila XENDIT_SECRET_KEY tidak diatur. */
export default async function Simulasi({ searchParams }: PageProps<"/checkout/simulasi">) {
  if (!paymentsSimulated()) redirect("/belajar");
  await requireViewer();
  const sp = await searchParams;
  const sb = await createClient();
  if (await isManualPayment(sb)) redirect("/belajar");
  const { data: o } = await sb.from("orders").select("id, number, total_idr").eq("id", String(sp.order)).maybeSingle();
  if (!o) redirect("/belajar");
  return (
    <div className="mx-auto max-w-md space-y-4">
      <Notice tone="warn">Mode simulasi: kunci Xendit belum diatur. Tidak ada uang yang ditarik.</Notice>
      <Card className="space-y-3 text-center">
        <p className="font-mono text-sm">{o.number}</p>
        <p className="text-3xl font-bold">{idr(o.total_idr)}</p>
        <form action={simulatePayment} className="grid grid-cols-2 gap-2">
          <input type="hidden" name="order_id" value={o.id} />
          <button name="outcome" value="fail" className="min-h-11 rounded-xl border border-line">Gagal / kedaluwarsa</button>
          <SubmitButton>Bayar (QRIS)</SubmitButton>
        </form>
      </Card>
    </div>
  );
}
