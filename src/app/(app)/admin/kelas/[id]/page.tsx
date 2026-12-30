import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, Field, inputClass, Notice, PageHeader, Table, td } from "@/components/ui";
import { ScheduleFields } from "@/components/schedule-fields";
import { pickTab, Tabs } from "@/components/tabs";
import { fmtDateTime, groupLabel, idr, label, levelLabel, nowMs, segmentLabel } from "@/lib/format";
import { settingNumbers } from "@/lib/settings";
import { SessionPlanEditor, type SessionPlan } from "@/components/session-plan-editor";
import { topicOptions } from "@/lib/syllabus";
import { adminEnroll, regenerateJoinCode, resetClassSessionPlans, saveClassSessionPlan, setClassStatus, substitute, transferMember, updateClass } from "../../actions";

const NEXT: Record<string, string[]> = {
  draft: ["open", "cancelled"], open: ["confirmed", "not_met", "cancelled"], confirmed: ["running", "cancelled"],
  running: ["completed", "cancelled"], not_met: ["open", "cancelled"],
};

const TABS = ["ringkas", "peserta", "sesi", "materi"] as const;

export default async function AdminKelasDetail({ params, searchParams }: PageProps<"/admin/kelas/[id]">) {
  const { id } = await params;
  const tab = pickTab((await searchParams).tab, TABS, "ringkas");
  const v = await requireRole("admin");
  const sb = await createClient();
  const { data: c } = await sb.from("classes").select("*, levels(number, title, track), teacher_profiles(display_name)").eq("id", id).maybeSingle();
  if (!c) notFound();
  const [{ data: members }, { data: sessions }, { data: teachers }, { data: siblings }, { data: product }, minutes, { data: plans }, { data: mods }, { count: wlCount }, topics, { data: syl }] = await Promise.all([
    sb.from("class_members").select("id, user_id, status, enrolled_reason, hold_expires_at, profiles:user_id(full_name, email)").eq("class_id", id).order("joined_at"),
    sb.from("sessions").select("id, seq, start_at, status, substitute_for, teacher_profiles:teacher_id(display_name)").eq("class_id", id).order("start_at"),
    sb.from("teacher_profiles").select("user_id, display_name").eq("status", "active"),
    sb.from("classes").select("id, title").eq("level_id", c.level_id).eq("purpose", "regular").neq("id", id).in("status", ["open", "confirmed", "running"]),
    c.price_product_id ? sb.from("products").select("price_idr").eq("id", c.price_product_id).maybeSingle() : Promise.resolve({ data: null }),
    settingNumbers(sb, "group_class.session_minutes", [60, 75, 90]),
    sb.from("class_session_plans").select("seq, title, summary, objectives, body_md, class_session_plan_lessons(lesson_id, sort_order), class_session_plan_topics(topic_id)").eq("class_id", id),
    sb.from("modules").select("title, sort_order, lessons(id, title, status, sort_order)").eq("level_id", c.level_id).order("sort_order"),
    sb.from("waitlist_entries").select("id", { count: "exact", head: true }).eq("class_id", id).in("status", ["waiting", "offered"]),
    topicOptions(sb),
    sb.rpc("rpc_class_syllabus_progress", { p_class: id }),
  ]);
  const sylProg = ((syl ?? []) as { topics_planned: number; topics_done: number; next_titles: string[] }[])[0];
  const sessionCount = c.session_count ?? (sessions ?? []).filter((s) => s.status !== "cancelled").length;
  const held = (members ?? []).filter((m) => m.status === "held" && m.hold_expires_at && new Date(m.hold_expires_at).getTime() > nowMs()).length;
  const dates: Record<number, string> = {};
  for (const s of sessions ?? []) if (s.seq && s.status !== "cancelled") dates[s.seq] = fmtDateTime(s.start_at, v.profile.timezone);
  const editable = c.format === "group" && ["draft", "open", "confirmed", "not_met"].includes(c.status);
  const scheduled = (sessions ?? []).filter((s) => s.status === "scheduled").length;
  const active = (members ?? []).filter((m) => m.status === "active").length;
  return (
    <div className="space-y-5">
      <PageHeader title={c.title} subtitle={<>Kode {c.code} · {levelLabel(c.levels as { number: number; title: string; track: string })} · {segmentLabel(c.segment)} · {groupLabel(c.learning_group)}{c.client_name ? ` · ${c.client_name}` : ""} · {(c.teacher_profiles as { display_name: string }).display_name} · {active}/{c.capacity} (min {c.min_quota}){c.quota_deadline && ` · batas kuota ${fmtDateTime(c.quota_deadline, v.profile.timezone)}`}</>}
        action={<Badge tone={c.status === "not_met" ? "danger" : "neutral"}>{label(c.status)}</Badge>} />
      {c.status_reason && <p className="text-sm text-muted">Alasan status: {c.status_reason}</p>}
      <Tabs base={`/admin/kelas/${id}`} active={tab} tabs={[
        { key: "ringkas", label: "Ringkasan & ubah" }, { key: "peserta", label: `Peserta (${active})` }, { key: "sesi", label: `Sesi (${scheduled} terjadwal)` }, { key: "materi", label: `Materi sesi (${plans?.length ?? 0}/${sessionCount})` },
      ]} />
      {tab === "ringkas" && <>
      {c.join_code && (
        <Card className="space-y-2">
          <h2 className="font-semibold">Kode gabung {c.client_name ? `untuk ${c.client_name}` : "(privat grup)"}</h2>
          <p className="text-sm">Bagikan ke peserta: <span className="rounded-lg bg-brand-soft px-2 py-1 font-mono text-lg font-bold tracking-widest">{c.join_code}</span></p>
          <p className="text-sm text-muted">Tautan: <span className="font-mono">/gabung/{c.join_code}</span>. Peserta login/daftar lalu bergabung tanpa pembayaran, sampai kuota {c.capacity} terisi.</p>
          {c.contract_note && <p className="text-sm text-muted">Catatan kontrak: {c.contract_note}</p>}
          <ActionForm action={regenerateJoinCode}><input type="hidden" name="class_id" value={id} /><SubmitButton variant="secondary">Buat kode baru</SubmitButton></ActionForm>
        </Card>
      )}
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
        <h2 className="mb-1 font-semibold">Ubah detail kelas</h2>
        {!editable && <Notice tone="warn">Kelas {label(c.status).toLowerCase()}: hanya judul yang bisa diubah. Ganti pengajar per sesi lewat tab Sesi.</Notice>}
        <ActionForm action={updateClass} className="mt-3 grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="class_id" value={id} />
          <Field label="Judul"><input name="title" required defaultValue={c.title} className={inputClass} /></Field>
          <Field label="Pengajar"><select name="teacher_id" defaultValue={c.teacher_id} disabled={!editable} className={inputClass}>{teachers?.map((t) => <option key={t.user_id} value={t.user_id}>{t.display_name}</option>)}</select>{!editable && <input type="hidden" name="teacher_id" value={c.teacher_id} />}</Field>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Kapasitas"><input name="capacity" type="number" min={Math.max(1, active)} max={10} defaultValue={c.capacity} disabled={!editable} className={inputClass} /></Field>
            <Field label="Kuota min"><input name="min_quota" type="number" min={1} max={10} defaultValue={c.min_quota} disabled={!editable} className={inputClass} /></Field>
            <Field label="Harga (Rp)" hint="Berlaku untuk checkout berikutnya"><input name="price_idr" type="number" min={0} step={1000} defaultValue={product?.price_idr ?? 0} className={inputClass} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Tanggal mulai"><input name="starts_on" type="date" defaultValue={c.starts_on} disabled={!editable} className={inputClass} /></Field>
            {c.session_count
              ? <Field label="Jumlah sesi" hint={c.ends_on ? `Selesai ${c.ends_on} (otomatis)` : undefined}><input name="session_count" type="number" min={1} max={60} defaultValue={c.session_count} disabled={!editable} className={inputClass} /></Field>
              : <Field label="Selesai"><input name="ends_on" type="date" defaultValue={c.ends_on} disabled={!editable} className={inputClass} /></Field>}
          </div>
          {c.format === "group" && <div className="sm:col-span-2"><ScheduleFields initial={c.schedule as { weekday: number; time: string; minutes: number }[]} minutes={minutes} disabled={!editable} />
            {editable && c.status !== "draft" && <p className="mt-1 text-xs text-muted">Mengubah jadwal menyusun ulang sesi mendatang yang belum punya presensi/tugas. Bentrok jadwal pengajar ditolak otomatis.</p>}</div>}
          <div><SubmitButton>Simpan perubahan</SubmitButton></div>
        </ActionForm>
        {product && <p className="mt-2 text-xs text-muted">Harga saat ini {idr(product.price_idr)}.</p>}
      </Card>
      </>}
      {tab === "peserta" && <Card>
        <h2 className="mb-1 font-semibold">Peserta</h2>
        <p className="mb-3 text-sm text-muted">Aktif <b className="text-ink">{active}</b>/{c.capacity} · minimal {c.min_quota} {active >= c.min_quota ? "✓ kuota terpenuhi" : `(kurang ${c.min_quota - active})`} · menunggu bayar {held} · daftar tunggu {wlCount ?? 0}. Teman sekelas terlihat oleh murid setelah kelas dikonfirmasi.</p>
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
      </Card>}
      {tab === "sesi" && <Card>
        <h2 className="mb-3 font-semibold">Sesi</h2>
        <Table head={["Sesi", "Waktu", "Pengajar", "Status", "Substitusi"]}>
          {sessions?.map((s) => (
            <tr key={s.id}>
              <td className={`${td} tabular-nums`}>{s.seq ?? "–"}</td>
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
      </Card>}
      {tab === "materi" && <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Materi per sesi</h2>
          <ActionForm action={resetClassSessionPlans} className="flex items-center gap-2">
            <input type="hidden" name="class_id" value={id} />
            <SubmitButton variant="ghost">Sinkron ulang dari template level</SubmitButton>
          </ActionForm>
        </div>
        <p className="text-xs text-muted">Disalin dari rencana sesi {levelLabel(c.levels as { number: number; title: string; track: string })} saat kelas dibuat. Perubahan di sini hanya berlaku untuk kelas ini. Murid melihat judul & ringkasan semua sesi; isi materi terbuka menjelang sesi.</p>
        {sylProg && sylProg.topics_planned > 0 && (
          <p className="text-sm"><b>Cakupan silabus:</b> {sylProg.topics_done}/{sylProg.topics_planned} topik terlaksana{sylProg.next_titles.length ? ` · berikutnya: ${sylProg.next_titles.slice(0, 3).join(", ")}` : ""}</p>
        )}
        <SessionPlanEditor count={sessionCount} action={saveClassSessionPlan} hidden={{ class_id: id }} dates={dates} topics={topics}
          plans={(plans ?? []).map((p): SessionPlan => ({ ...p, lesson_ids: [...p.class_session_plan_lessons].sort((a, b) => a.sort_order - b.sort_order).map((x) => x.lesson_id), topic_ids: (p.class_session_plan_topics as { topic_id: string }[]).map((x) => x.topic_id) }))}
          lessons={(mods ?? []).flatMap((m) => [...(m.lessons as { id: string; title: string; status: string; sort_order: number }[])].sort((a, b) => a.sort_order - b.sort_order).map((l) => ({ id: l.id, title: l.title, module: m.title, status: l.status })))} />
      </Card>}
    </div>
  );
}
