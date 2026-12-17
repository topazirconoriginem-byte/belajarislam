import { nowMs } from "@/lib/format";
import { requireRole } from "@/lib/auth";
import { PRIVATE_CREDITS_ENABLED } from "@/lib/features";
import { settingBool } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { Card, PageHeader, Stat, Table, td } from "@/components/ui";
import { ActionList, DashboardGrid, PrimaryAction, RailCard, type ActionItem, type Primary } from "@/components/primary-action";
import { IconAward, IconCalendar, IconChart, IconMushaf, IconShield, IconUsers, IconWallet } from "@/components/icons";

/** FR-RPT-01..03: funnel, operasional, belajar — agregat saja (FR-RPT-05). */
export default async function AdminReports({ searchParams }: PageProps<"/admin">) {
  await requireRole("admin");
  const sp = await searchParams;
  const days = Number(sp.hari ?? 30);
  const sb = await createClient();
  const from = new Date(nowMs() - days * 864e5).toISOString();
  const count = { count: "exact" as const, head: true };
  const [{ data: funnel }, { data: ops }, { data: learning }, { data: revenue }, creds, toPublish, inReview, refunds, notMet, unpaid, privateOrders, privateClasses] = await Promise.all([
    sb.rpc("rpc_report_funnel", { p_from: from, p_to: new Date().toISOString() }),
    sb.rpc("rpc_report_operations"),
    sb.rpc("rpc_report_learning"),
    sb.from("orders").select("total_idr").eq("status", "paid").gte("paid_at", from),
    // Antrian tindakan admin — hitungan ringan saja
    sb.from("teacher_certifications").select("id", count).eq("status", "pending"),
    sb.from("lessons").select("id", count).eq("status", "approved"),
    sb.from("lessons").select("id", count).eq("status", "in_review"),
    sb.from("refunds").select("id", count).eq("status", "requested"),
    sb.from("classes").select("id", count).eq("status", "not_met"),
    sb.from("orders").select("id", count).eq("status", "pending"),
    sb.from("orders").select("id, order_items!inner(products!inner(kind, level_id))").eq("status", "paid").eq("order_items.products.kind", "private_credits").not("order_items.products.level_id", "is", null),
    sb.from("classes").select("source_order_id").not("source_order_id", "is", null),
  ]);
  const recitationOn = await settingBool(sb, "feature.recitation", false);
  const f = (funnel ?? []) as { step: string; users: number }[];
  const o = ops as { fill_rate: number | null; not_met_pct: number | null; review_sla_pct: number | null; overdue_reviews: number } | null;
  const l = learning as { level_pass_first_try_pct: number | null; week4_retention_pct: number | null; certificates: number } | null;
  const rev = (revenue ?? []).reduce((a, r) => a + Number(r.total_idr), 0);
  const base = f[0]?.users || 0;

  const n = (r: { count: number | null }) => r.count ?? 0;
  const scheduled = new Set((privateClasses.data ?? []).map((c) => c.source_order_id));
  const toSchedule = PRIVATE_CREDITS_ENABLED ? 0 : (privateOrders.data ?? []).filter((x) => !scheduled.has(x.id)).length;
  const todo = ([
    n(unpaid) > 0 && { key: "pay", title: `${n(unpaid)} pembayaran menunggu konfirmasi`, meta: "Cocokkan dengan mutasi rekening", href: "/admin/keuangan?status=pending", cta: "Konfirmasi", tone: "urgent" },
    toSchedule > 0 && { key: "privat", title: `${toSchedule} privat perlu dijadwalkan`, meta: "Sudah lunas, tentukan pengajar & jadwal", href: "/admin/kelas#privat", cta: "Jadwalkan", tone: "urgent" },
    n(refunds) > 0 && { key: "refund", title: `${n(refunds)} permintaan refund`, meta: "Butuh persetujuan (maker-checker)", href: "/admin/keuangan", cta: "Tinjau", tone: "urgent" },
    n(notMet) > 0 && { key: "notmet", title: `${n(notMet)} kelas tidak memenuhi kuota`, meta: "Tawarkan pindah kelas, jadwal ulang, atau refund", href: "/admin/kelas", cta: "Tindak", tone: "urgent" },
    n(creds) > 0 && { key: "creds", title: `${n(creds)} kredensial pengajar menunggu verifikasi`, meta: "Periksa dokumen bukti", href: "/admin/pengajar", cta: "Verifikasi" },
    n(toPublish) > 0 && { key: "pub", title: `${n(toPublish)} materi siap diterbitkan`, meta: "Sudah disetujui peninjau", href: "/admin/konten", cta: "Terbitkan" },
    n(inReview) > 0 && { key: "rev", title: `${n(inReview)} materi sedang direview`, meta: "Menunggu musyrif / peninjau akhir", href: "/admin/konten", cta: "Lihat" },
    (o?.overdue_reviews ?? 0) > 0 && { key: "sla", title: `${o?.overdue_reviews} setoran lewat SLA koreksi`, meta: "Eskalasi ke musyrif / pengajar", href: "/admin/pengajar", cta: "Lihat" },
  ] as (ActionItem | false)[]).filter((x): x is ActionItem => !!x);
  const [top, ...rest] = todo;
  const primary: Primary = top
    ? { kind: top.tone === "urgent" ? "pay" : "review", eyebrow: "Perlu ditindak", title: top.title, body: String(top.meta ?? ""), href: top.href, cta: top.cta }
    : { kind: "idle", title: "Tidak ada antrian tindakan. Alhamdulillah!", body: "Buka kelas baru atau perbarui katalog untuk periode berikutnya.", href: "/admin/kelas", cta: "Kelola kelas" };
  const shortcuts = [
    { href: "/admin/kelas", label: "Kelas & sesi", icon: IconCalendar },
    { href: "/admin/kelas/pendaftaran", label: "Pendaftaran", icon: IconUsers },
    { href: "/admin/pengajar", label: "Pengajar", icon: IconAward },
    { href: "/admin/konten", label: "Konten", icon: IconMushaf },
    { href: "/admin/katalog", label: "Katalog & harga", icon: IconWallet },
    { href: "/admin/pengguna", label: "Pengguna", icon: IconUsers },
    { href: "/admin/keuangan", label: "Keuangan", icon: IconChart },
    { href: "/admin/pengaturan", label: "Kebijakan", icon: IconShield },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="Admin" subtitle={`Ringkasan ${days} hari terakhir`}
        action={<div className="flex gap-1 rounded-full border border-line bg-surface p-1 text-sm">{[7, 30, 90].map((d) => <Link key={d} href={`/admin?hari=${d}`} className={`rounded-full px-3 py-1 ${d === days ? "bg-brand text-brand-ink" : "hover:bg-brand-soft"}`}>{d} hari</Link>)}</div>} />
      <PrimaryAction action={primary} />
      <DashboardGrid
        main={<>
          {rest.length > 0 && <ActionList title="Antrian lainnya" items={rest} />}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Fill rate kelas" value={o?.fill_rate != null ? `${o.fill_rate}%` : "–"} hint="Target ≥70%" />
            <Stat label="Kelas NOT_MET" value={o?.not_met_pct != null ? `${o.not_met_pct}%` : "–"} hint="Target ≤20%" />
            {recitationOn && <Stat label="Koreksi dalam SLA" value={o?.review_sla_pct != null ? `${o.review_sla_pct}%` : "–"} hint="Target ≥90%" />}
            <Stat label="Pendapatan" value={new Intl.NumberFormat("id-ID", { notation: "compact", style: "currency", currency: "IDR" }).format(rev)} />
            <Stat label="Retensi minggu ke-4" value={l?.week4_retention_pct != null ? `${l.week4_retention_pct}%` : "–"} hint="Target ≥60%" />
            <Stat label="Lulus percobaan pertama" value={l?.level_pass_first_try_pct != null ? `${l.level_pass_first_try_pct}%` : "–"} hint="Target ≥60%" />
            <Stat label="Sertifikat terbit" value={l?.certificates ?? 0} />
            {recitationOn && <Stat label="Setoran lewat SLA" value={o?.overdue_reviews ?? 0} />}
          </div>
          <Card>
            <h2 className="mb-3 font-bold">Funnel</h2>
            <Table head={["Tahap", "Pengguna", "Konversi dari daftar"]}>
              {f.map((s) => (
                <tr key={s.step}><td className={td}>{s.step}</td><td className={td}>{s.users}</td><td className={td}>{base ? `${Math.round((100 * s.users) / base)}%` : "–"}</td></tr>
              ))}
            </Table>
          </Card>
        </>}
        rail={
          <RailCard title="Pintasan">
            <div className="grid grid-cols-2 gap-2">
              {shortcuts.map((x) => (
                <Link key={x.href} href={x.href} className="flex flex-col gap-1.5 rounded-2xl border border-line p-3 text-sm font-semibold hover:border-brand hover:bg-brand-soft"><x.icon size={20} className="text-brand" />{x.label}</Link>
              ))}
            </div>
          </RailCard>
        }
      />
    </div>
  );
}
