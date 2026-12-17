import Link from "next/link";
import { redirect } from "next/navigation";
import { FAMILY_ENABLED } from "@/lib/features";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, buttonClass, Card, Empty, Field, inputClass, Notice, PageHeader } from "@/components/ui";
import { ActionList, DashboardGrid, PrimaryAction, RailCard, type ActionItem, type Primary } from "@/components/primary-action";
import { competencyDescriptions } from "@/lib/settings";
import { ProgressPanel, type Progress } from "@/components/progress";
import { ageFromYm, fmtDateTime, idr, label, nowMs } from "@/lib/format";
import { addChild, createMinor, revokeConsent, startPhoneOtp, verifyPhoneOtp } from "./actions";
import { ReportForm } from "./report-form";

/** §7.13 Portal Orang Tua/Wali: profil anak (3–12, tanpa login) & remaja, jadwal, kehadiran, nilai sesi, catatan, pembayaran, safeguarding. */
export default async function WaliPage({ searchParams }: PageProps<"/wali">) {
  if (!FAMILY_ENABLED) redirect("/belajar");
  const v = await requireViewer();
  const sp = await searchParams;
  const sb = await createClient();
  const tz = v.profile.timezone;
  const { data: links } = await sb.from("guardian_links").select("minor_user_id, activated_at, profiles:minor_user_id(id, full_name, status, account_type, birth_year_month)").eq("guardian_user_id", v.userId).eq("status", "active");
  const { data: invites } = await sb.from("minor_invites").select("id, full_name, email, accepted_at").eq("guardian_user_id", v.userId).is("accepted_at", null);
  const { data: orders } = await sb.from("orders").select("id, number, status, total_idr, created_at, beneficiary:beneficiary_id(full_name)").eq("buyer_id", v.userId).order("created_at", { ascending: false }).limit(10);
  const phoneVerified = !!v.profile.phone_verified_at;

  const minors = await Promise.all((links ?? []).map(async (l) => {
    const id = l.minor_user_id;
    const recitationOn = !!(await sb.rpc("recitation_available_for", { p_user: id })).data;
    const [{ data: members }, { data: subs }, { data: notes }, { data: msgSummary }] = await Promise.all([
      sb.from("class_members").select("class_id, classes(id, title)").eq("user_id", id).eq("status", "active"),
      sb.from("recitation_submissions").select("id, status, submitted_at, assignments(title)").eq("user_id", id).neq("status", "draft").order("submitted_at", { ascending: false }).limit(5),
      sb.from("teacher_notes").select("body, created_at").eq("learner_id", id).eq("shared_with_guardian", true).order("created_at", { ascending: false }).limit(3),
      sb.rpc("rpc_guardian_message_summary", { p_minor: id }),
    ]);
    const classIds = (members ?? []).map((m) => m.class_id);
    const [{ data: sessions }, { data: att }] = await Promise.all([
      sb.from("sessions").select("id, start_at, status").in("class_id", classIds.length ? classIds : ["00000000-0000-0000-0000-000000000000"]).gte("start_at", new Date(nowMs() - 14 * 864e5).toISOString()).order("start_at").limit(8),
      sb.from("attendance").select("session_id, status, score, teacher_note, marked_at").eq("user_id", id).order("marked_at", { ascending: false }),
    ]);
    const progress = await Promise.all(classIds.map(async (c) => (await sb.rpc("fn_class_progress", { p_class: c, p_learner: id })).data as Progress));
    const graded = (att ?? []).filter((a) => a.score != null || a.teacher_note).slice(0, 3);
    return { l, members, subs, notes, msgSummary: msgSummary as { teacher_name: string; messages_7d: number }[] | null, sessions, att: new Map((att ?? []).map((a) => [a.session_id, a.status])), graded, progress, recitationOn };
  }));

  const descriptions = await competencyDescriptions(sb);

  // Satu aksi utama wali: verifikasi WA → tagihan → sesi anak terdekat → daftarkan kelas
  const nameOf = (l: (typeof minors)[number]["l"]) => (l.profiles as unknown as { full_name: string }).full_name;
  const unpaid = (orders ?? []).filter((o) => o.status === "pending");
  const upcoming = minors.flatMap((m) => (m.sessions ?? []).filter((s) => s.status === "scheduled" && new Date(s.start_at).getTime() > nowMs()).map((s) => ({ ...s, who: nameOf(m.l), mid: m.l.minor_user_id })))
    .sort((a, b) => a.start_at.localeCompare(b.start_at));
  const noClass = minors.find((m) => !m.members?.length);
  const primary: Primary =
    !phoneVerified ? { kind: "consent", title: "Verifikasi nomor WhatsApp Anda", body: "Wajib sebelum memberi persetujuan atau membuat profil remaja. Kode dikirim via WhatsApp.", href: "#verifikasi-wa", cta: "Verifikasi sekarang" }
    : unpaid[0] ? { kind: "pay", title: "Selesaikan pembayaran", body: `${unpaid[0].number} · ${idr(unpaid[0].total_idr)}${unpaid.length > 1 ? ` · +${unpaid.length - 1} tagihan lain` : ""}. Kursi kelas ditahan sementara.`, href: `/belajar/transaksi/${unpaid[0].id}`, cta: "Bayar sekarang" }
    : !minors.length ? { kind: "setup", title: "Tambahkan profil anak", body: "Anak 3–12 tahun tidak perlu akun. Remaja 13–17 mendapat undangan login dengan persetujuan Anda.", href: "#tambah-anak", cta: "Tambah profil anak" }
    : upcoming[0] ? { kind: "next", title: `Sesi ${upcoming[0].who} berikutnya`, body: `${fmtDateTime(upcoming[0].start_at, tz)} — dampingi anak bergabung 5 menit sebelum mulai.`, href: `/wali/anak/${upcoming[0].mid}`, cta: "Lihat sesi" }
    : noClass ? { kind: "setup", title: `Daftarkan ${nameOf(noClass.l)} ke kelas`, body: "Pilih kelas kelompok sesuai usia atau booking sesi privat.", href: `/program?segmen=${(noClass.l.profiles as unknown as { account_type: string }).account_type === "child" ? "child" : "minor"}&peserta=${noClass.l.minor_user_id}`, cta: "Pilih kelas" }
    : { kind: "idle", title: "Semua beres. Alhamdulillah!", body: "Tidak ada sesi terjadwal dalam waktu dekat. Pantau kemajuan anak di bawah.", href: "/program", cta: "Lihat kelas lain" };
  const todo: ActionItem[] = [
    ...unpaid.slice(primary.kind === "pay" ? 1 : 0).map((o) => ({ key: o.id, title: `Tagihan ${o.number}`, meta: `${(o.beneficiary as unknown as { full_name: string }).full_name} · ${idr(o.total_idr)}`, href: `/belajar/transaksi/${o.id}`, cta: "Bayar", tone: "urgent" as const })),
    ...minors.filter((m) => !m.members?.length && m !== noClass).map((m) => ({ key: `k${m.l.minor_user_id}`, title: `${nameOf(m.l)} belum punya kelas`, meta: "Daftarkan ke kelas atau privat", href: `/program?peserta=${m.l.minor_user_id}`, cta: "Pilih kelas" })),
    ...(invites ?? []).map((i) => ({ key: i.id, title: `Undangan untuk ${i.full_name}`, meta: `Menunggu ${i.email} masuk & menerima`, href: "#tambah-remaja", cta: "Lihat" })),
  ];
  return (
    <div className="space-y-5">
      <PageHeader title="Anak & Wali" subtitle="Daftarkan putra-putri ke kelas, pantau jadwal, kehadiran, dan nilai sesi." />
      {sp.ok === "approved" && <Notice tone="ok">Persetujuan tercatat. Akun remaja kini aktif.</Notice>}
      <PrimaryAction action={primary} />
      <DashboardGrid
        main={<>
          {todo.length > 0 && <ActionList items={todo} />}
      {!phoneVerified && (
            <Card id="verifikasi-wa" className="space-y-3">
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

      {minors.map(({ l, members, subs, notes, msgSummary, sessions, att, graded, progress, recitationOn }) => {
            const p = l.profiles as unknown as { id: string; full_name: string; status: string; account_type: string; birth_year_month: string | null };
            const isChild = p.account_type === "child";
            return (
              <Card key={p.id} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold">{p.full_name} <Badge>{isChild ? `Anak · ${ageFromYm(p.birth_year_month) ?? "?"} th` : "Remaja"}</Badge> {!isChild && <Badge tone={p.status === "active" ? "ok" : "warn"}>{label(p.status)}</Badge>}</h2>
                  <div className="flex flex-wrap gap-2">
                    {!!members?.length && <Link href={`/wali/anak/${p.id}`} className={buttonClass("primary", "min-h-9 px-4 text-sm")}>Kelas & sesi</Link>}
                    <Link href={`/program?segmen=${isChild ? "child" : "minor"}&peserta=${p.id}`} className={buttonClass("secondary", "min-h-9 px-4 text-sm")}>Daftarkan kelas</Link>
                    <Link href={`/belajar/privat?peserta=${p.id}`} className={buttonClass("secondary", "min-h-9 px-4 text-sm")}>Booking privat</Link>
                  </div>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <h3 className="text-sm font-semibold text-muted">Jadwal & kehadiran (2 minggu)</h3>
                    <ul className="mt-1 text-sm">{sessions?.map((s) => <li key={s.id} className="flex justify-between py-0.5"><span>{fmtDateTime(s.start_at, tz)}</span><span>{att.get(s.id) ? label(att.get(s.id)) : label(s.status)}</span></li>)}</ul>
                    {!sessions?.length && <p className="text-sm text-muted">Belum ada sesi.</p>}
                  </div>
                  {recitationOn ? (
                  <div>
                    <h3 className="text-sm font-semibold text-muted">Status setoran</h3>
                    <ul className="mt-1 text-sm">{subs?.map((s) => <li key={s.id} className="flex justify-between py-0.5"><span>{(s.assignments as unknown as { title: string } | null)?.title ?? "Setoran bebas"}</span><span>{label(s.status)}</span></li>)}</ul>
                    {!subs?.length && <p className="text-sm text-muted">Belum ada setoran.</p>}
                  </div>
                  ) : (
                  <div>
                    <h3 className="text-sm font-semibold text-muted">Nilai & catatan sesi terakhir</h3>
                    <ul className="mt-1 space-y-1 text-sm">{graded.map((g) => <li key={g.session_id}>{g.score != null && <Badge tone="ok">Nilai {g.score}/5</Badge>} {g.teacher_note}</li>)}</ul>
                    {!graded.length && <p className="text-sm text-muted">Belum ada nilai sesi.</p>}
                  </div>
                  )}
                </div>
                {progress.filter(Boolean).map((pr, i) => <div key={i} className="rounded-xl border border-line p-3"><p className="mb-2 text-sm font-semibold">{(members?.[i]?.classes as unknown as { title: string })?.title}</p><ProgressPanel p={pr} descriptions={descriptions} /></div>)}
                {!!notes?.length && <div><h3 className="text-sm font-semibold text-muted">Catatan pengajar</h3>{notes.map((n, i) => <p key={i} className="mt-1 text-sm">“{n.body}”</p>)}</div>}
                {!!msgSummary?.length && <p className="text-xs text-muted">Ringkasan pesan 7 hari: {msgSummary.map((m) => `${m.teacher_name} (${m.messages_7d})`).join(", ")}. Salinan penuh dapat diminta melalui Pusat Privasi.</p>}
                {!isChild && <details className="text-sm"><summary className="flex min-h-11 cursor-pointer items-center text-danger">Cabut persetujuan</summary>
                  <ActionForm action={revokeConsent} className="mt-2 space-y-2"><input type="hidden" name="minor_id" value={p.id} />
                    <input name="reason" placeholder="Alasan (opsional)" className={inputClass} /><SubmitButton variant="danger">Cabut persetujuan & nonaktifkan akun</SubmitButton></ActionForm>
                </details>}
              </Card>
            );
          })}
          {!minors.length && <Empty>Belum ada profil anak atau remaja. Tambahkan profil anak lewat panel &ldquo;Tambah anggota keluarga&rdquo;.</Empty>}

        </>}
        rail={<>
          <RailCard title="Sesi terdekat">
            {upcoming.length ? (
              <ul className="space-y-2 text-sm">{upcoming.slice(0, 5).map((s) => (
                <li key={s.id}><Link href={`/wali/anak/${s.mid}`} className="flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 hover:bg-brand-soft"><span className="font-semibold">{s.who}</span><span className="text-muted">{fmtDateTime(s.start_at, tz)}</span></Link></li>
              ))}</ul>
            ) : <p className="text-sm text-muted">Belum ada sesi terjadwal.</p>}
          </RailCard>
          <RailCard title="Tambah anggota keluarga">
            <div className="space-y-2">
      <details id="tambah-anak" className="group rounded-2xl border border-line px-3 py-1" open={!minors.length}>
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">+ Profil anak (3–12 tahun)</summary>
        <p className="mt-1 text-sm text-muted">Anak tidak perlu akun/login. Anda yang mendaftarkan, membayar, dan mendampingi anak saat sesi.</p>
        <ActionForm action={addChild} className="mt-3 grid gap-3">
          <Field label="Nama anak"><input name="full_name" required minLength={2} className={inputClass} /></Field>
          <Field label="Tahun & bulan lahir"><input name="birth_ym" type="month" required className={inputClass} /></Field>
          <Field label="Jenis kelamin"><select name="learning_group" required className={inputClass}><option value="ikhwan">Laki-laki</option><option value="akhwat">Perempuan</option></select></Field>
          <label className="flex gap-2 text-sm"><input type="checkbox" name="consent" required className="mt-1" />
            <span>Sebagai orang tua/wali sah, saya menyetujui pemrosesan data pribadi anak saya sesuai <Link className="underline" href="/kebijakan/privasi">Pemberitahuan Privasi</Link>.</span></label>
          <div><SubmitButton>Simpan profil anak</SubmitButton></div>
        </ActionForm>
      </details>
      <details id="tambah-remaja" className="group rounded-2xl border border-line px-3 py-1">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">+ Profil remaja (13–17 tahun)</summary>
        {invites?.map((i) => <p key={i.id} className="mt-1 text-sm text-muted">Undangan menunggu: {i.full_name} ({i.email})</p>)}
        <ActionForm action={createMinor} className="mt-3 grid gap-3">
          <Field label="Nama remaja"><input name="full_name" required className={inputClass} /></Field>
          <Field label="Email remaja" hint="Untuk undangan login"><input name="email" type="email" required className={inputClass} /></Field>
          <Field label="Tahun & bulan lahir"><input name="birth_ym" type="month" required className={inputClass} /></Field>
          <Field label="Kelompok belajar"><select name="learning_group" required className={inputClass}><option value="ikhwan">Ikhwan</option><option value="akhwat">Akhwat</option></select></Field>
          <label className="flex gap-2 text-sm"><input type="checkbox" name="consent" required className="mt-1" />
            <span>Sebagai orang tua/wali sah, saya menyetujui pemrosesan data pribadi anak saya sesuai <Link className="underline" href="/kebijakan/privasi">Pemberitahuan Privasi</Link> (versi 2026-11), termasuk rekaman suara setoran untuk koreksi.</span></label>
          <div><SubmitButton>Buat profil & kirim undangan</SubmitButton></div>
        </ActionForm>
      </details>
            </div>
          </RailCard>
          <RailCard title="Pembayaran" action={unpaid.length ? <Badge tone="warn">{unpaid.length} belum dibayar</Badge> : undefined}>
            <ul className="divide-y divide-line text-sm">{orders?.slice(0, 5).map((o) => (
              <li key={o.id}><Link href={`/belajar/transaksi/${o.id}`} className="flex justify-between gap-2 py-2 hover:text-brand"><span className="truncate">{o.number} · {(o.beneficiary as unknown as { full_name: string }).full_name}</span><span className="shrink-0">{idr(o.total_idr)} · {label(o.status)}</span></Link></li>
            ))}</ul>
            {!orders?.length && <p className="text-sm text-muted">Belum ada transaksi.</p>}
          </RailCard>
                <section id="lapor"><RailCard title="Laporkan kekhawatiran">
        <p className="text-sm text-muted">Langsung ke tim perlindungan ilmuone — tidak terlihat oleh pengajar.</p>
        <ReportForm minors={minors.map((m) => ({ id: m.l.minor_user_id, name: (m.l.profiles as unknown as { full_name: string }).full_name }))} />
      </RailCard></section>
        </>}
      />
    </div>
  );
}
