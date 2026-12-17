import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { cell, DataTable } from "@/components/data-table";
import { TableToolbar } from "@/components/table-toolbar";
import { Badge, Field, inputClass, Notice, PageHeader } from "@/components/ui";
import { levelName } from "@/lib/curriculum";
import { fmtDateTime } from "@/lib/format";
import { parseTableParams, safeLike } from "@/lib/table-params";
import { TRIAL_LABEL, TRIAL_STATUSES, TRIAL_TONE, type TrialStatus } from "@/lib/trial";
import { adminCancelTrial, adminRescheduleTrial } from "../actions";

type Row = {
  id: string; status: TrialStatus; cancel_reason: string | null; teacher_id: string;
  profiles: { full_name: string } | null; programs: { title: string } | null; teacher_profiles: { display_name: string } | null;
  sessions: { start_at: string } | null; orders: { id: string; number: string } | null; levels: { title: string } | null;
};

/** Daftar trial: pantau status, pindahkan jadwal, atau batalkan. Pembayaran dikonfirmasi di Keuangan. */
export default async function AdminTrial({ searchParams }: PageProps<"/admin/trial">) {
  await requireRole("admin");
  const sp = await searchParams;
  const p = parseTableParams(sp, { sortable: ["created_at"], defaultSort: "created_at", filters: { status: [...TRIAL_STATUSES] } });
  const sb = await createClient();
  let q = sb.from("trials")
    .select("id, status, cancel_reason, teacher_id, profiles:user_id!inner(full_name), programs(title), teacher_profiles(display_name), sessions(start_at), orders(id, number), levels:recommended_level_id(title)", { count: "exact" })
    .order(p.sort, { ascending: !p.desc }).range(p.from, p.to);
  if (p.filters.status) q = q.eq("status", p.filters.status);
  if (p.q) q = q.ilike("profiles.full_name", `%${safeLike(p.q)}%`);
  const [{ data, count }, { data: teachers }, { data: rooms }] = await Promise.all([
    q,
    sb.from("teacher_profiles").select("user_id, display_name").eq("status", "active").order("display_name"),
    sb.from("teacher_meeting_rooms").select("teacher_id"),
  ]);
  const rows = (data ?? []) as unknown as Row[];
  const ready = new Set((rooms ?? []).map((r) => r.teacher_id));
  const missing = (teachers ?? []).filter((t) => !ready.has(t.user_id));

  return (
    <div className="space-y-5">
      <PageHeader title="Trial" subtitle={<>{count ?? 0} trial. Konfirmasi pembayaran di <Link href="/admin/keuangan?status=pending" className="text-brand underline">Keuangan</Link>, harga di <Link href="/admin/katalog?tab=harga" className="text-brand underline">Katalog</Link>.</>} />
      {missing.length > 0 && <Notice tone="warn">Belum mengisi link Zoom, jadi tidak muncul di jadwal trial: {missing.map((t) => t.display_name).join(", ")}.</Notice>}
      <TableToolbar placeholder="Cari nama peserta" filters={[{ key: "status", label: "Status", options: TRIAL_STATUSES.map((s) => ({ value: s, label: TRIAL_LABEL[s] })) }]} />
      <DataTable sp={sp} params={p} total={count ?? 0} columns={[
        { key: "who", label: "Peserta" }, { key: "when", label: "Jadwal" }, { key: "teacher", label: "Pengajar" }, { key: "status", label: "Status" }, { key: "order", label: "Pesanan" }, { key: "act", label: "" },
      ]}>
        {rows.map((t) => (
          <tr key={t.id}>
            <td className={cell}><b>{t.profiles?.full_name}</b><span className="block text-xs text-muted">{t.programs?.title}</span></td>
            <td className={`${cell} whitespace-nowrap`}>{t.sessions && fmtDateTime(t.sessions.start_at)}</td>
            <td className={cell}>{t.teacher_profiles?.display_name}</td>
            <td className={cell}><Badge tone={TRIAL_TONE[t.status]}>{TRIAL_LABEL[t.status]}</Badge>
              {(t.levels || t.cancel_reason) && <span className="mt-1 block text-xs text-muted">{t.levels ? `Saran: ${levelName(t.levels.title)}` : t.cancel_reason}</span>}</td>
            <td className={cell}>{t.orders && <Link href={`/belajar/transaksi/${t.orders.id}`} className="font-mono text-brand underline">{t.orders.number}</Link>}</td>
            <td className={cell}>{["pending_payment", "scheduled", "expired"].includes(t.status) && (
              <details className="relative">
                <summary className="cursor-pointer list-none rounded-lg border border-line px-3 py-1 text-xs font-semibold hover:bg-brand-soft">Ubah</summary>
                <div className="absolute right-0 z-20 mt-1 w-80 space-y-4 rounded-2xl border border-line bg-surface p-4 shadow-xl">
                  <ActionForm action={adminRescheduleTrial} className="space-y-2">
                    <input type="hidden" name="trial_id" value={t.id} />
                    <Field label="Jadwal baru (WIB)"><input name="start_at" type="datetime-local" required className={inputClass} /></Field>
                    <Field label="Pengajar" hint="Harus sesama jenis dan punya link Zoom">
                      <select name="teacher_id" defaultValue={t.teacher_id} className={inputClass}>{teachers?.filter((x) => ready.has(x.user_id)).map((x) => <option key={x.user_id} value={x.user_id}>{x.display_name}</option>)}</select>
                    </Field>
                    <SubmitButton className="w-full">Pindahkan jadwal</SubmitButton>
                  </ActionForm>
                  {t.status !== "expired" && (
                    <ActionForm action={adminCancelTrial} className="space-y-2 border-t border-line pt-3">
                      <input type="hidden" name="trial_id" value={t.id} />
                      <Field label="Alasan pembatalan"><input name="reason" required className={inputClass} /></Field>
                      <SubmitButton variant="danger" className="w-full">Batalkan trial</SubmitButton>
                      {t.status === "scheduled" && <p className="text-xs text-muted">Pengembalian uang diajukan terpisah di Keuangan.</p>}
                    </ActionForm>
                  )}
                </div>
              </details>
            )}</td>
          </tr>
        ))}
      </DataTable>
    </div>
  );
}
