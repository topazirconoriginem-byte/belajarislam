import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, inputClass, PageHeader, Table, td } from "@/components/ui";
import { fmtDateTime, label } from "@/lib/format";
import { adminEnroll, setClassStatus, substitute, transferMember } from "../../actions";

const NEXT: Record<string, string[]> = {
  draft: ["open", "cancelled"], open: ["confirmed", "not_met", "cancelled"], confirmed: ["running", "cancelled"],
  running: ["completed", "cancelled"], not_met: ["open", "cancelled"],
};

export default async function AdminKelasDetail({ params }: PageProps<"/admin/kelas/[id]">) {
  const { id } = await params;
  const v = await requireRole("admin");
  const sb = await createClient();
  const { data: c } = await sb.from("classes").select("*, levels(number, title), teacher_profiles(display_name)").eq("id", id).maybeSingle();
  if (!c) notFound();
  const [{ data: members }, { data: sessions }, { data: teachers }, { data: siblings }] = await Promise.all([
    sb.from("class_members").select("id, user_id, status, enrolled_reason, hold_expires_at, profiles:user_id(full_name, email)").eq("class_id", id).order("joined_at"),
    sb.from("sessions").select("id, start_at, status, substitute_for, teacher_profiles:teacher_id(display_name)").eq("class_id", id).order("start_at"),
    sb.from("teacher_profiles").select("user_id, display_name").eq("status", "active"),
    sb.from("classes").select("id, title").eq("level_id", c.level_id).neq("id", id).in("status", ["open", "confirmed", "running"]),
  ]);
  const active = (members ?? []).filter((m) => m.status === "active").length;
  return (
    <div className="space-y-5">
      <PageHeader title={c.title} subtitle={<>Kode {c.code} · Level {(c.levels as { number: number }).number} · {(c.teacher_profiles as { display_name: string }).display_name} · {active}/{c.capacity} (min {c.min_quota}){c.quota_deadline && ` · batas kuota ${fmtDateTime(c.quota_deadline, v.profile.timezone)}`}</>}
        action={<Badge tone={c.status === "not_met" ? "danger" : "neutral"}>{label(c.status)}</Badge>} />
      {c.status_reason && <p className="text-sm text-muted">Alasan status: {c.status_reason}</p>}
      <Card>
        <h2 className="mb-2 font-semibold">Ubah status</h2>
        <p className="mb-2 text-xs text-muted">Membuka kelas (draf → open) membuat sesi otomatis dari jadwal berulang, melewati hari libur.</p>
        <ActionForm action={setClassStatus} className="flex flex-wrap gap-2">
          <input type="hidden" name="class_id" value={id} />
          <select name="status" className={`${inputClass} max-w-48`}>{(NEXT[c.status] ?? []).map((s) => <option key={s} value={s}>{label(s)}</option>)}</select>
          <input name="reason" placeholder="Alasan (wajib untuk pembatalan)" className={`${inputClass} max-w-sm`} />
          <SubmitButton>Terapkan</SubmitButton>
        </ActionForm>
      </Card>
      <Card>
        <h2 className="mb-3 font-semibold">Peserta</h2>
        <Table head={["Nama", "Status", "Catatan", "Pindah kelas"]}>
          {members?.map((m) => (
            <tr key={m.id}>
              <td className={td}>{(m.profiles as unknown as { full_name: string }).full_name}<div className="text-xs text-muted">{(m.profiles as unknown as { email: string }).email}</div></td>
              <td className={td}>{label(m.status)}</td>
              <td className={td}>{m.enrolled_reason}</td>
              <td className={td}>{m.status === "active" && !!siblings?.length && (
                <ActionForm action={transferMember} className="flex gap-1">
                  <input type="hidden" name="member_id" value={m.id} /><input type="hidden" name="class_id" value={id} />
                  <select name="to_class" className="rounded-lg border border-line bg-surface px-2 text-xs">{siblings.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select>
                  <input name="reason" required placeholder="alasan" className="w-24 rounded-lg border border-line bg-surface px-2 text-xs" />
                  <SubmitButton variant="ghost">Pindah</SubmitButton>
                </ActionForm>
              )}</td>
            </tr>
          ))}
        </Table>
        <ActionForm action={adminEnroll} className="mt-3 flex flex-wrap gap-2">
          <input type="hidden" name="class_id" value={id} />
          <input name="email" type="email" required placeholder="Email peserta" className={`${inputClass} max-w-xs`} />
          <input name="reason" required placeholder="Alasan (beasiswa/kompensasi)" className={`${inputClass} max-w-xs`} />
          <SubmitButton variant="secondary">Enroll manual</SubmitButton>
        </ActionForm>
      </Card>
      <Card>
        <h2 className="mb-3 font-semibold">Sesi</h2>
        <Table head={["Waktu", "Pengajar", "Status", "Substitusi"]}>
          {sessions?.map((s) => (
            <tr key={s.id}>
              <td className={td}>{fmtDateTime(s.start_at, v.profile.timezone)}</td>
              <td className={td}>{(s.teacher_profiles as unknown as { display_name: string }).display_name}{s.substitute_for && <Badge tone="warn">pengganti</Badge>}</td>
              <td className={td}>{label(s.status)}</td>
              <td className={td}>{s.status === "scheduled" && (
                <ActionForm action={substitute} className="flex gap-1">
                  <input type="hidden" name="session_id" value={s.id} /><input type="hidden" name="class_id" value={id} />
                  <select name="teacher_id" className="rounded-lg border border-line bg-surface px-2 text-xs">{teachers?.map((t) => <option key={t.user_id} value={t.user_id}>{t.display_name}</option>)}</select>
                  <input name="reason" required placeholder="alasan" className="w-24 rounded-lg border border-line bg-surface px-2 text-xs" />
                  <SubmitButton variant="ghost">Ganti</SubmitButton>
                </ActionForm>
              )}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
