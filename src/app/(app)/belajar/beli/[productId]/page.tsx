import Link from "next/link";
import { notFound } from "next/navigation";
import { requireViewer, hasRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Field, inputClass, Notice, PageHeader } from "@/components/ui";
import { fmtDate, fmtDateTime, idr, WEEKDAYS } from "@/lib/format";
import { FAMILY_ENABLED, PRIVATE_CREDITS_ENABLED, segmentOn } from "@/lib/features";
import { checkout } from "../../actions";
import { isManualPayment, settingBool, settingNumber } from "@/lib/settings";
import { getTrialCredit } from "@/lib/trial";

/** Checkout. Anak & remaja tidak membayar sendiri — orang tua/wali yang membayar (FR-PAY-05). */
export default async function BeliPage({ params, searchParams }: PageProps<"/belajar/beli/[productId]">) {
  const { productId } = await params;
  const sp = await searchParams;
  const v = await requireViewer();
  const sb = await createClient();
  const { data: p } = await sb.from("products").select("id, kind, name, description, credits, validity_days, price_idr, max_participants, session_minutes, segment").eq("id", productId).eq("active", true).maybeSingle();
  if (!p || !segmentOn(p.segment)) notFound();
  const [bypass, manual, holdHours] = await Promise.all([settingBool(sb, "payment.bypass", false), isManualPayment(sb), settingNumber(sb, "payment.manual_hold_hours", 24)]);
  const classId = typeof sp.kelas === "string" ? sp.kelas : "";
  const { data: cls } = classId ? await sb.from("classes").select("title, schedule, starts_on, ends_on, session_count, segment").eq("id", classId).maybeSingle() : { data: null };
  if (cls && !segmentOn(cls.segment)) notFound();
  const { data: minors } = hasRole(v, "guardian")
    ? await sb.from("guardian_links").select("minor_user_id, profiles:minor_user_id(full_name, status, account_type)").eq("guardian_user_id", v.userId).eq("status", "active")
    : { data: [] };
  // Kelas anak: hanya profil anak yang relevan; selain itu diri sendiri + anak/remaja
  const kids = (minors ?? []).filter((m) => cls?.segment !== "child" || (m.profiles as unknown as { account_type: string }).account_type === "child");
  const selfOk = hasRole(v, "learner") && cls?.segment !== "child";
  // Potongan trial dihitung ulang di rpc_create_order; di sini hanya ditampilkan
  const credit = selfOk && !kids.length && ["group_class", "private_credits"].includes(p.kind) ? await getTrialCredit(sb) : null;
  const cut = credit && !credit.pending_order ? Math.min(credit.amount_idr, p.price_idr) : 0;
  const isMinor = v.profile.account_type === "minor";

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <PageHeader title="Pembayaran" />
      <Card>
        <h2 className="font-semibold">{p.name}</h2>
        {cls && <div className="text-sm text-muted">
          <p className="font-medium text-ink">{cls.title}</p>
          <p>{cls.session_count ? `${cls.session_count} sesi · ` : ""}setiap {((cls.schedule ?? []) as { weekday: number; time: string }[]).map((x) => `${WEEKDAYS[x.weekday]} ${x.time}`).join(" & ")} WIB</p>
          {cls.starts_on && <p>Mulai {fmtDate(cls.starts_on)}{cls.ends_on && ` – selesai ${fmtDate(cls.ends_on)}`}</p>}
        </div>}
        {p.credits && <p className="text-sm text-muted">{p.credits} pertemuan privat{p.session_minutes ? ` × ${p.session_minutes} mnt` : ""} · {p.max_participants > 1 ? `hingga ${p.max_participants} peserta${FAMILY_ENABLED ? " (Anda + anak/keluarga)" : ""}` : "1 peserta"} {PRIVATE_CREDITS_ENABLED && ` · berlaku ${p.validity_days ?? 90} hari`}</p>}
        {cut > 0 ? (
          <dl className="mt-3 grid grid-cols-2 gap-y-1 text-sm tabular-nums">
            <dt className="text-muted">Harga kelas</dt><dd className="text-right">{idr(p.price_idr)}</dd>
            <dt className="text-muted">Potongan trial</dt><dd className="text-right">−{idr(cut)}</dd>
            <dt className="self-end font-bold">Total</dt><dd className="text-right text-2xl font-bold">{idr(p.price_idr - cut)}</dd>
          </dl>
        ) : <p className="mt-2 text-2xl font-bold">{idr(p.price_idr)}</p>}
        {cut > 0 && <p className="mt-2 text-sm text-muted">Potongan berlaku sampai {fmtDateTime(credit!.expires_at, v.profile.timezone)}.</p>}
        {credit?.pending_order && <p className="mt-2 text-sm text-muted">Potongan trialmu sedang dipakai di <Link href={`/belajar/transaksi/${credit.pending_order}`} className="font-semibold text-brand hover:underline">pesanan yang belum dibayar</Link>.</p>}
      </Card>
      {isMinor ? (
        <Notice tone="warn">Pembayaran untuk peserta remaja dilakukan oleh orang tua/wali dari Portal Wali. Minta wali membuka tautan program ini.</Notice>
      ) : cls?.segment === "child" && !kids.length ? (
        <Notice tone="warn">Kelas ini untuk anak usia 3–6 tahun. <a href="/wali#tambah-anak" className="font-semibold underline">Tambahkan profil anak</a> terlebih dahulu, lalu kembali ke halaman ini.</Notice>
      ) : (
        <>
        {bypass && p.price_idr > 0 && <Notice tone="info">Mode simulasi: pembayaran dilewati, order langsung tercatat lunas tanpa tagihan.</Notice>}
        <ActionForm action={checkout}>
          <input type="hidden" name="product_id" value={p.id} />
          <input type="hidden" name="class_id" value={classId} />
          {!!kids.length && p.kind !== "private_credits" && (
            <Field label="Untuk siapa?">
              <select name="beneficiary_id" defaultValue={typeof sp.peserta === "string" ? sp.peserta : ""} className={inputClass}>
                {selfOk && <option value={v.userId}>Saya sendiri</option>}
                {kids.map((m) => { const k = m.profiles as unknown as { full_name: string; account_type: string };
                  return <option key={m.minor_user_id} value={m.minor_user_id}>{k.full_name} ({k.account_type === "child" ? "anak" : "remaja"})</option>; })}
              </select>
            </Field>
          )}
          {p.kind === "private_credits" && p.max_participants > 1 && <p className="text-sm text-muted">Kredit paket tercatat atas nama Anda. {FAMILY_ENABLED ? "Saat booking, pilih peserta (Anda dan/atau anak). Anggota keluarga dewasa lain bergabung dengan kode kelas." : "Peserta lain bergabung dengan kode kelas yang muncul setelah booking pertama."}</p>}
          <Field label="Kode promo (opsional)"><input name="promo" className={inputClass} autoComplete="off" /></Field>
          <p className="text-xs text-muted">{manual
            ? <>Bayar lewat transfer, lalu kirim bukti ke admin. {p.kind === "private_credits" ? "Setelah dikonfirmasi, admin menghubungimu untuk menentukan pengajar dan jadwal." : `Kursi ditahan ${holdHours} jam sambil menunggu konfirmasi.`}</>
            : "Pembayaran via QRIS, Virtual Account, atau e-wallet melalui payment gateway berizin. Kursi kelas ditahan 30 menit selama pembayaran diproses."}</p>
          <SubmitButton className="w-full">{manual ? "Buat pesanan" : "Lanjut bayar"}</SubmitButton>
        </ActionForm>
        </>
      )}
    </div>
  );
}
