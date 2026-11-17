import Link from "next/link";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, buttonClass, Card, Empty, Field, inputClass, Notice, PageHeader } from "@/components/ui";
import { competencyDescriptions } from "@/lib/settings";
import { ProgressPanel, type Progress } from "@/components/progress";
import { fmtDateTime, idr, label , nowMs } from "@/lib/format";
import { createMinor, revokeConsent, startPhoneOtp, verifyPhoneOtp } from "./actions";
import { ReportForm } from "./report-form";

/** §7.13 Portal Wali: kelola profil remaja, persetujuan, jadwal, kehadiran, setoran, skor, catatan, pembayaran, safeguarding. */
export default async function WaliPage({ searchParams }: PageProps<"/wali">) {
  const v = await requireViewer();
  const sp = await searchParams;
  const sb = await createClient();
  const tz = v.profile.timezone;
  const { data: links } = await sb.from("guardian_links").select("minor_user_id, activated_at, profiles:minor_user_id(id, full_name, status)").eq("guardian_user_id", v.userId).eq("status", "active");
  const { data: invites } = await sb.from("minor_invites").select("id, full_name, email, accepted_at").eq("guardian_user_id", v.userId).is("accepted_at", null);
  const { data: orders } = await sb.from("orders").select("id, number, status, total_idr, created_at, beneficiary:beneficiary_id(full_name)").eq("buyer_id", v.userId).order("created_at", { ascending: false }).limit(10);
  const phoneVerified = !!v.profile.phone_verified_at;

  const minors = await Promise.all((links ?? []).map(async (l) => {
    const id = l.minor_user_id;
    const [{ data: members }, { data: subs }, { data: notes }, { data: msgSummary }] = await Promise.all([
      sb.from("class_members").select("class_id, classes(id, title)").eq("user_id", id).eq("status", "active"),
      sb.from("recitation_submissions").select("id, status, submitted_at, assignments(title)").eq("user_id", id).neq("status", "draft").order("submitted_at", { ascending: false }).limit(5),
      sb.from("teacher_notes").select("body, created_at").eq("learner_id", id).eq("shared_with_guardian", true).order("created_at", { ascending: false }).limit(3),
      sb.rpc("rpc_guardian_message_summary", { p_minor: id }),
    ]);
    const classIds = (members ?? []).map((m) => m.class_id);
    const [{ data: sessions }, { data: att }] = await Promise.all([
      sb.from("sessions").select("id, start_at, status").in("class_id", classIds.length ? classIds : ["00000000-0000-0000-0000-000000000000"]).gte("start_at", new Date(nowMs() - 14 * 864e5).toISOString()).order("start_at").limit(8),
      sb.from("attendance").select("session_id, status").eq("user_id", id),
    ]);
    const progress = await Promise.all(classIds.map(async (c) => (await sb.rpc("fn_class_progress", { p_class: c, p_learner: id })).data as Progress));
    return { l, members, subs, notes, msgSummary: msgSummary as { teacher_name: string; messages_7d: number }[] | null, sessions, att: new Map((att ?? []).map((a) => [a.session_id, a.status])), progress };
  }));

  const descriptions = await competencyDescriptions(sb);
  return (
    <div className="space-y-6">
      <PageHeader title="Portal Wali" subtitle="Pantau jadwal, kehadiran, dan kemajuan putra-putri Anda." />
      {sp.ok === "approved" && <Notice tone="ok">Persetujuan tercatat. Akun remaja kini aktif.</Notice>}

      {!phoneVerified && (
        <Card className="space-y-3">
          <h2 className="font-semibold">Verifikasi nomor WhatsApp</h2>
          <p className="text-sm text-muted">Wajib sebelum memberi persetujuan atau membuat profil remaja.</p>
          <ActionForm action={startPhoneOtp} className="flex flex-wrap gap-2">
            <input name="phone" type="tel" required placeholder="+62812xxxxxxx" pattern="^\+[1-9][0-9 -]{7,16}$" className={`${inputClass} max-w-xs`} />
            <SubmitButton variant="secondary">Kirim kode</SubmitButton>
          </ActionForm>
          <ActionForm action={verifyPhoneOtp} className="flex flex-wrap gap-2">
            <input name="code" inputMode="numeric" maxLength={6} required placeholder="Kode 6 digit" className={`${inputClass} max-w-xs`} />
            <SubmitButton>Verifikasi</SubmitButton>
          </ActionForm>
        </Card>
      )}

      {minors.map(({ l, members, subs, notes, msgSummary, sessions, att, progress }) => {
        const p = l.profiles as unknown as { id: string; full_name: string; status: string };
        return (
          <Card key={p.id} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">{p.full_name} <Badge tone={p.status === "active" ? "ok" : "warn"}>{label(p.status)}</Badge></h2>
              <div className="flex gap-2">
                <Link href="/program?segmen=minor" className={buttonClass("secondary")}>Daftarkan kelas</Link>
                <Link href={`/belajar/privat?peserta=${p.id}`} className={buttonClass("secondary")}>Booking privat</Link>
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <h3 className="text-sm font-semibold text-muted">Jadwal & kehadiran (2 minggu)</h3>
                <ul className="mt-1 text-sm">{sessions?.map((s) => <li key={s.id} className="flex justify-between py-0.5"><span>{fmtDateTime(s.start_at, tz)}</span><span>{att.get(s.id) ? label(att.get(s.id)) : label(s.status)}</span></li>)}</ul>
                {!sessions?.length && <p className="text-sm text-muted">Belum ada sesi.</p>}
              </div>
              <div>
                <h3 className="text-sm font-semibold text-muted">Status setoran</h3>
                <ul className="mt-1 text-sm">{subs?.map((s) => <li key={s.id} className="flex justify-between py-0.5"><span>{(s.assignments as unknown as { title: string } | null)?.title ?? "Setoran bebas"}</span><span>{label(s.status)}</span></li>)}</ul>
                {!subs?.length && <p className="text-sm text-muted">Belum ada setoran.</p>}
              </div>
            </div>
            {progress.filter(Boolean).map((pr, i) => <div key={i} className="rounded-xl border border-line p-3"><p className="mb-2 text-sm font-semibold">{(members?.[i]?.classes as unknown as { title: string })?.title}</p><ProgressPanel p={pr} descriptions={descriptions} /></div>)}
            {!!notes?.length && <div><h3 className="text-sm font-semibold text-muted">Catatan pengajar</h3>{notes.map((n, i) => <p key={i} className="mt-1 text-sm">“{n.body}”</p>)}</div>}
            {!!msgSummary?.length && <p className="text-xs text-muted">Ringkasan pesan 7 hari: {msgSummary.map((m) => `${m.teacher_name} (${m.messages_7d})`).join(", ")}. Salinan penuh dapat diminta melalui Pusat Privasi.</p>}
            <details className="text-sm"><summary className="cursor-pointer text-danger">Cabut persetujuan</summary>
              <ActionForm action={revokeConsent} className="mt-2 space-y-2"><input type="hidden" name="minor_id" value={p.id} />
                <input name="reason" placeholder="Alasan (opsional)" className={inputClass} /><SubmitButton variant="danger">Cabut persetujuan & nonaktifkan akun</SubmitButton></ActionForm>
            </details>
          </Card>
        );
      })}
      {!minors.length && <Empty>Belum ada profil remaja yang ditautkan.</Empty>}

      <Card>
        <h2 className="font-semibold">Tambah profil remaja (13–17 tahun)</h2>
        {invites?.map((i) => <p key={i.id} className="mt-1 text-sm text-muted">Undangan menunggu: {i.full_name} ({i.email})</p>)}
        <ActionForm action={createMinor} className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Nama remaja"><input name="full_name" required className={inputClass} /></Field>
          <Field label="Email remaja" hint="Untuk undangan login"><input name="email" type="email" required className={inputClass} /></Field>
          <Field label="Tahun & bulan lahir"><input name="birth_ym" type="month" required className={inputClass} /></Field>
          <Field label="Kelompok belajar"><select name="learning_group" required className={inputClass}><option value="ikhwan">Ikhwan</option><option value="akhwat">Akhwat</option></select></Field>
          <label className="flex gap-2 text-sm sm:col-span-2"><input type="checkbox" name="consent" required className="mt-1" />
            <span>Sebagai orang tua/wali sah, saya menyetujui pemrosesan data pribadi anak saya sesuai <Link className="underline" href="/kebijakan/privasi">Pemberitahuan Privasi</Link> (versi 2026-11), termasuk rekaman suara setoran untuk koreksi.</span></label>
          <div className="sm:col-span-2"><SubmitButton>Buat profil & kirim undangan</SubmitButton></div>
        </ActionForm>
      </Card>

      <Card>
        <h2 className="mb-2 font-semibold">Pembayaran</h2>
        <ul className="divide-y divide-line text-sm">{orders?.map((o) => (
          <li key={o.id}><Link href={`/belajar/transaksi/${o.id}`} className="flex justify-between py-2 hover:text-brand"><span>{o.number} · {(o.beneficiary as unknown as { full_name: string }).full_name}</span><span>{idr(o.total_idr)} · {label(o.status)}</span></Link></li>
        ))}</ul>
      </Card>

      <Card id="lapor">
        <h2 className="font-semibold">Laporkan kekhawatiran (safeguarding)</h2>
        <p className="text-sm text-muted">Langsung ke petugas safeguarding lembaga — tidak terlihat oleh pengajar.</p>
        <ReportForm minors={minors.map((m) => ({ id: m.l.minor_user_id, name: (m.l.profiles as unknown as { full_name: string }).full_name }))} />
      </Card>
    </div>
  );
}
