import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, buttonClass, Card, Empty, Field, inputClass, Notice, PageHeader, Stat, Table, td } from "@/components/ui";
import { fmtDate, fmtDateTime, label, levelLabel, WEEKDAYS } from "@/lib/format";
import { CLASS_STATUSES, enrollmentPeriod, type EnrollmentRow } from "@/lib/enrollment";
import { friendlyError } from "@/lib/errors";

/** Rekap pendaftaran kelas kelompok per periode mulai — untuk persiapan pembukaan kelas. */
export default async function RekapPendaftaran({ searchParams }: PageProps<"/admin/kelas/pendaftaran">) {
  const v = await requireRole("admin");
  const per = enrollmentPeriod(await searchParams);
  const sb = await createClient();
  const [{ data, error }, { data: levels }] = await Promise.all([
    sb.rpc("rpc_admin_enrollment_summary", { p_from: per.from, p_to: per.to, p_level: per.level, p_status: per.status }),
    sb.from("levels").select("id, number, title, track").order("track").order("number"),
  ]);
  const rows = (data ?? []) as EnrollmentRow[];
  const sum = (k: "active" | "held" | "waitlisted" | "seats_left") => rows.reduce((n, r) => n + Number(r[k]), 0);
  const met = rows.filter((r) => r.quota_met).length;
  const qs = new URLSearchParams({ from: per.from, to: per.to, ...(per.level ? { level: per.level } : {}), ...(per.status ? { status: per.status } : {}) });

  return (
    <div className="space-y-5">
      <PageHeader title="Rekap pendaftaran" subtitle={<>Kelas kelompok yang mulai {fmtDate(per.from)} – {fmtDate(per.to)}</>}
        action={<div className="flex flex-wrap gap-2"><Link href="/admin/kelas" className={buttonClass("secondary")}>← Kelas</Link><a href={`/api/admin/pendaftaran?${qs}`} className={buttonClass("secondary")}>Unduh CSV</a></div>} />

      <form method="get" className="grid gap-2 rounded-3xl border border-line bg-surface p-4 sm:grid-cols-5 sm:items-end">
        <Field label="Mulai dari"><input name="from" type="date" defaultValue={per.from} className={inputClass} /></Field>
        <Field label="Sampai"><input name="to" type="date" defaultValue={per.to} className={inputClass} /></Field>
        <Field label="Kurikulum"><select name="level" defaultValue={per.level ?? ""} className={inputClass}><option value="">Semua kurikulum</option>{levels?.map((l) => <option key={l.id} value={l.id}>{levelLabel(l)}</option>)}</select></Field>
        <Field label="Status"><select name="status" defaultValue={per.status ?? ""} className={inputClass}><option value="">Semua status</option>{CLASS_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></Field>
        <button className={buttonClass("primary")}>Terapkan</button>
      </form>

      {error && <Notice tone="danger">{friendlyError(error)}</Notice>}

      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Kelas di periode" value={rows.length} />
        <Stat label="Murid terdaftar (aktif)" value={sum("active")} hint={`${sum("held")} menunggu bayar · ${sum("waitlisted")} daftar tunggu`} />
        <Stat label="Kuota minimum terpenuhi" value={`${met}/${rows.length}`} />
        <Stat label="Kursi tersisa" value={sum("seats_left")} />
      </div>

      <Card>
        {!rows.length ? <Empty>Tidak ada kelas yang mulai pada periode ini.</Empty> : (
          <Table head={["Kelas", "Mulai", "Jadwal", "Terdaftar", "Kuota min", "Menunggu bayar", "Daftar tunggu", "Batas kuota", "Status"]}>
            {rows.map((r) => {
              const pct = Math.round((r.active / Math.max(r.capacity, 1)) * 100);
              return (
                <tr key={r.class_id}>
                  <td className={td}><Link href={`/admin/kelas/${r.class_id}?tab=peserta`} className="font-medium text-brand underline">{r.title}</Link>
                    <div className="text-xs text-muted">{r.code} · L{r.level_number} · {r.teacher_name} · {r.segment === "minor" ? "Remaja" : "Dewasa"} {r.learning_group === "ikhwan" ? "laki-laki" : "perempuan"}</div></td>
                  <td className={`${td} whitespace-nowrap`}>{r.starts_on}{r.ends_on && <div className="text-xs text-muted">s.d. {r.ends_on} · {r.session_count} sesi</div>}</td>
                  <td className={`${td} text-xs`}>{(r.schedule ?? []).map((s) => `${WEEKDAYS[s.weekday]} ${s.time}`).join(", ")}</td>
                  <td className={td}>
                    <span className="font-semibold tabular-nums">{r.active}/{r.capacity}</span>
                    <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-line"><div className="h-full bg-brand" style={{ width: `${pct}%` }} /></div>
                  </td>
                  <td className={td}>{r.quota_met ? <Badge tone="ok">✓ min {r.min_quota}</Badge> : <Badge tone="warn">kurang {r.min_quota - r.active}</Badge>}</td>
                  <td className={`${td} tabular-nums`}>{r.held}</td>
                  <td className={`${td} tabular-nums`}>{r.waitlisted}</td>
                  <td className={`${td} whitespace-nowrap text-xs`}>{r.quota_deadline ? fmtDateTime(r.quota_deadline, v.profile.timezone) : "–"}</td>
                  <td className={td}><Badge tone={r.status === "not_met" ? "danger" : r.status === "open" ? "warn" : r.status === "running" || r.status === "confirmed" ? "ok" : "neutral"}>{label(r.status)}</Badge></td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>
      <p className="text-xs text-muted">Murid baru bisa melihat teman sekelasnya setelah kelas dikonfirmasi (kuota minimum terpenuhi). Konfirmasi lewat detail kelas → Ubah status, atau otomatis pada batas kuota.</p>
    </div>
  );
}
