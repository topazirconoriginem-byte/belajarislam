import Link from "next/link";
import type { Metadata } from "next";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { groupSlots, SlotPicker } from "@/components/slot-picker";
import { Stepper } from "@/components/tabs";
import { Badge, buttonClass, Card, cx, Empty, Field, inputClass, Notice, PageHeader, Radio } from "@/components/ui";
import { adminContact } from "@/lib/contact";
import { levelHref, levelName } from "@/lib/curriculum";
import { fmtDateTime, idr, nowMs } from "@/lib/format";
import { settingNumber } from "@/lib/settings";
import { getTrialCredit, getTrialOffer, TRIAL_LABEL, TRIAL_START, TRIAL_TONE, type TrialStatus } from "@/lib/trial";
import { bookTrial, cancelTrial, rescheduleTrial } from "./actions";

export const metadata: Metadata = { title: "Trial kelas" };

type Slot = { slot_start: string; teacher_id: string; teacher_name: string };
type Trial = {
  id: string; status: TrialStatus; result_note: string | null; recommended_format: string | null;
  programs: { title: string } | null; teacher_profiles: { display_name: string } | null;
  sessions: { id: string; start_at: string; end_at: string } | null; orders: { id: string; total_idr: number; expires_at: string | null } | null;
  levels: { title: string; programs: { slug: string } | null } | null; classes: { id: string; title: string } | null;
};

/** Trial kelas 1-on-1: pilih program → jadwal → konfirmasi & bayar, lalu status, tombol masuk, dan saran kelas. */
export default async function TrialPage({ searchParams }: PageProps<"/belajar/trial">) {
  const v = await requireViewer();
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const tz = v.profile.timezone;
  const sb = await createClient();
  const [offer, { data: rows }, freeHours] = await Promise.all([
    getTrialOffer(sb),
    sb.from("trials").select("id, status, result_note, recommended_format, programs(title), teacher_profiles(display_name), sessions(id, start_at, end_at), orders(id, total_idr, expires_at), levels:recommended_level_id(title, programs(slug)), classes:recommended_class_id(id, title)")
      .eq("user_id", v.userId).order("created_at", { ascending: false }).limit(1),
    settingNumber(sb, "private.cancel_free_hours", 12),
  ]);
  const trial = (rows?.[0] ?? null) as unknown as Trial | null;
  // Tagihan yang lewat batas baru ditandai kedaluwarsa saat jadwal dibaca lagi
  const lapsed = trial?.status === "pending_payment" && !!trial.orders?.expires_at && new Date(trial.orders.expires_at).getTime() < nowMs();
  const live = trial && !lapsed && (trial.status === "pending_payment" || trial.status === "scheduled") ? trial : null;
  const start = live?.sessions ? new Date(live.sessions.start_at).getTime() : 0;
  const over = !!live?.sessions && new Date(live.sessions.end_at).getTime() < nowMs();
  const changeable = !!live && start - nowMs() >= freeHours * 3600_000;
  const moving = changeable && one("ubah") === "1";
  const contact = adminContact("Pertanyaan tentang trial", "Assalamu'alaikum, saya ingin bertanya tentang trial kelas di ilmuone.");
  const ask = <p className="text-sm text-muted">Ada pertanyaan? <a href={contact.href} target="_blank" rel="noopener" className="font-semibold text-brand hover:underline">Tanya admin lewat {contact.whatsapp ? "WhatsApp" : "email"}</a></p>;

  if (live && !moving) {
    const paid = live.status === "scheduled";
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <PageHeader title="Trial kelasmu" />
        {one("ok") === "jadwal" && <Notice tone="ok">Jadwal trial sudah diganti.</Notice>}
        <Card className="space-y-4">
          <Badge tone={TRIAL_TONE[live.status]}>{TRIAL_LABEL[live.status]}</Badge>
          <div>
            <p className="font-display text-2xl font-bold">{fmtDateTime(live.sessions!.start_at, tz)}</p>
            <p className="mt-1 text-muted">{live.programs?.title} bersama {live.teacher_profiles?.display_name ?? "pengajar ilmuone"}, lewat Zoom</p>
          </div>
          {over && paid ? <p className="text-muted">Trial sudah selesai. Pengajar sedang menuliskan saran kelas untukmu; kami kabari lewat email dan WhatsApp.</p> : paid ? <>
            <a href={`/api/sesi/${live.sessions!.id}/masuk`} className={buttonClass("cta", "w-full sm:w-auto")}>Masuk trial</a>
            <p className="text-sm text-muted">Tombol masuk aktif 15 menit sebelum mulai. Siapkan mushaf atau aplikasi Al-Qur&apos;an, dan cari tempat yang tenang.</p>
          </> : <>
            <Link href={`/belajar/transaksi/${live.orders!.id}`} className={buttonClass("cta", "w-full sm:w-auto")}>Lihat cara bayar · {idr(live.orders!.total_idr)}</Link>
            {live.orders!.expires_at && <p className="text-sm text-muted">Jadwal ini kami simpan sampai {fmtDateTime(live.orders!.expires_at, tz)}. Setelah itu jamnya dibuka lagi untuk peserta lain.</p>}
          </>}
        </Card>
        {changeable ? (
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/belajar/trial?ubah=1" className={buttonClass("secondary")}>Ganti jadwal</Link>
            <details className="text-sm">
              <summary className={buttonClass("ghost", "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>Batalkan trial</summary>
              <ActionForm action={cancelTrial} className="mt-2 space-y-2 rounded-2xl border border-line bg-surface p-4">
                <input type="hidden" name="trial_id" value={live.id} />
                <p>{paid ? "Trial dibatalkan dan admin memproses pengembalian pembayaranmu." : "Jadwal dilepas dan tagihannya dibatalkan."}</p>
                <SubmitButton variant="danger">Ya, batalkan</SubmitButton>
              </ActionForm>
            </details>
          </div>
        ) : !over && <p className="text-sm text-muted">Jadwal hanya bisa diganti atau dibatalkan paling lambat {freeHours} jam sebelum trial. Bila ada kendala, hubungi admin.</p>}
        {ask}
      </div>
    );
  }

  // Hasil trial terakhir; pemesanan baru tetap bisa dibuka lewat ?baru=1
  if (trial && !moving && one("baru") !== "1" && !one("program") && (trial.status === "completed" || trial.status === "no_show")) {
    const lv = trial.levels;
    const classHref = lv?.programs ? levelHref(lv.programs.slug, lv.title) : "/program";
    const isPrivate = trial.recommended_format === "private";
    const credit = await getTrialCredit(sb);
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <PageHeader title={lv ? "Saran kelas untukmu" : "Trial kelas"} />
        {credit && !credit.pending_order && <Notice tone="ok">Biaya trial {idr(credit.amount_idr)} otomatis dipotong dari kelas pertamamu bila kamu mendaftar sebelum {fmtDateTime(credit.expires_at, tz)}.</Notice>}
        {lv ? (
          <Card className="space-y-4">
            <div>
              <p className="font-display text-3xl font-bold">{levelName(lv.title)}</p>
              <p className="mt-1 text-muted">{trial.programs?.title} · {isPrivate ? "privat 1-on-1" : "kelas kelompok"}</p>
            </div>
            {trial.result_note && <blockquote className="border-l-2 border-accent pl-4">{trial.result_note}<footer className="mt-1 text-sm text-muted">{trial.teacher_profiles?.display_name ?? "Pengajar trial"}</footer></blockquote>}
            <div className="flex flex-wrap gap-2">
              <Link href={trial.classes ? `/kelas/${trial.classes.id}` : `${classHref}#${isPrivate ? "privat" : "jadwal"}`} className={buttonClass("cta")}>{trial.classes ? "Lihat jadwal yang disarankan" : "Lihat kelas ini"}</Link>
              <Link href="/program" className={buttonClass("secondary")}>Bandingkan kelas lain</Link>
            </div>
          </Card>
        ) : <Card className="space-y-3"><p>Pengajar mencatat kamu tidak hadir di trial terakhir.{trial.result_note && ` ${trial.result_note}`}</p><Link href="/belajar/trial?baru=1" className={buttonClass("cta")}>Pesan trial lagi</Link></Card>}
        {ask}
      </div>
    );
  }

  if (!offer && !moving) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <PageHeader title="Trial kelas" />
        <Empty title="Trial sedang tidak dibuka." action={<Link href="/program" className={buttonClass("secondary")}>Lihat daftar kelas</Link>}>Kamu tetap bisa langsung memilih kelas.</Empty>
        {ask}
      </div>
    );
  }

  const { data: programs } = await sb.from("programs").select("id, slug, title, summary").eq("status", "published").order("sort_order");
  const program = programs?.find((p) => p.slug === one("program") && TRIAL_START[p.slug]);
  const startOf = program ? TRIAL_START[program.slug] : null;
  const kondisi = startOf?.options.some((o) => o.v === one("kondisi")) ? one("kondisi") : "";
  const ready = moving || (!!program && !!kondisi);
  const { data: slotRows, error: slotError } = ready ? await sb.rpc("rpc_trial_slots", { p_days: 14 }) : { data: [], error: null };
  const slots = (slotRows ?? []) as Slot[];
  const byDay = groupSlots([...new Set(slots.map((s) => s.slot_start))], tz);
  const day = byDay.has(one("hari")) ? one("hari") : [...byDay.keys()][0];
  const slot = slots.some((s) => s.slot_start === one("slot")) ? one("slot") : "";
  const teachers = slots.filter((s) => s.slot_start === slot);
  const qs = (patch: Record<string, string | null>) => {
    const u = new URLSearchParams();
    for (const [k, val] of Object.entries({ ubah: moving ? "1" : null, baru: one("baru") || null, program: program?.slug ?? null, kondisi: kondisi || null, hari: day ?? null, slot: slot || null, ...patch })) if (val) u.set(k, val);
    return `/belajar/trial?${u}`;
  };
  const step = !ready ? 0 : !slot ? 1 : 2;
  const choice = "flex min-h-12 items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left hover:border-brand hover:bg-brand-soft";

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={moving ? "Ganti jadwal trial" : "Pesan trial kelas"}
        subtitle={moving ? `Sekarang: ${fmtDateTime(live!.sessions!.start_at, tz)}` : `${offer!.minutes} menit berdua dengan pengajar, ${idr(offer!.price_idr)}. Kamu mencoba belajar, pengajar menyarankan kelas yang pas.`} />
      {one("ok") === "batal" && <Notice tone="ok">Trial dibatalkan.</Notice>}
      {!moving && (lapsed || trial?.status === "expired") && <Notice tone="warn">Batas pembayaran trial sebelumnya sudah lewat, jadi jadwalnya dilepas. Pilih jadwal baru, atau hubungi admin bila kamu sudah transfer.</Notice>}
      <Card className="space-y-5">
        {!moving && <Stepper steps={["Kondisimu", "Jadwal", "Konfirmasi"]} current={step} />}

        {step === 0 && <>
          <section className="space-y-2">
            <h2 className="font-bold">Mau belajar apa dulu?</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {programs?.filter((p) => TRIAL_START[p.slug]).map((p) => (
                <Link key={p.id} href={qs({ program: p.slug, kondisi: null })} scroll={false} aria-current={program?.id === p.id ? "true" : undefined}
                  className={cx(choice, "!block", program?.id === p.id ? "border-brand bg-brand-soft" : "border-line")}>
                  <b>{p.title}</b>{p.summary && <span className="mt-0.5 block text-sm text-muted">{p.summary}</span>}
                </Link>
              ))}
            </div>
          </section>
          {startOf && (
            <section className="space-y-2">
              <h2 className="font-bold">{startOf.q}</h2>
              <div className="grid gap-2">
                {startOf.options.map((o) => <Link key={o.v} href={qs({ kondisi: o.v })} className={cx(choice, "border-line")}>{o.label}<span aria-hidden className="text-brand">→</span></Link>)}
              </div>
            </section>
          )}
        </>}

        {step === 1 && (day ? (
          <div className="space-y-4">
            <SlotPicker byDay={byDay} day={day} tz={tz} dayHref={(d) => qs({ hari: d, slot: null })} slotHref={(iso) => qs({ slot: iso })} />
            <p className="text-sm text-muted">Waktu ditampilkan menurut zona waktumu. Pengajarnya sesama jenis.</p>
          </div>
        ) : (
          <Empty title={slotError ? "Jadwal belum bisa dimuat." : "Belum ada jadwal trial yang kosong."} action={<a href={contact.href} target="_blank" rel="noopener" className={buttonClass("secondary")}>Tanya admin</a>}>
            {slotError ? "Coba muat ulang halaman ini beberapa saat lagi." : "Coba lagi besok, atau minta admin mencarikan waktu."}
          </Empty>
        ))}

        {step === 2 && (
          <ActionForm action={moving ? rescheduleTrial : bookTrial} className="space-y-4">
            <input type="hidden" name="start_at" value={slot} />
            {moving ? <input type="hidden" name="trial_id" value={live!.id} /> : <><input type="hidden" name="program_id" value={program!.id} /><input type="hidden" name="kondisi" value={kondisi} /></>}
            <div className="rounded-2xl bg-brand-soft p-4">
              <p className="text-lg font-bold">{fmtDateTime(slot, tz)}</p>
              {!moving && <p className="text-sm text-muted">{program!.title} · {startOf!.options.find((o) => o.v === kondisi)!.label}</p>}
              <Link href={qs({ slot: null })} className="inline-block py-1 text-sm font-semibold text-brand hover:underline">Ganti waktu</Link>
            </div>
            {teachers.length > 1 ? (
              <fieldset className="space-y-1">
                <legend className="mb-1 font-semibold">Pengajar</legend>
                <Radio name="teacher_id" value="" defaultChecked label="Siapa saja yang tersedia" />
                {teachers.map((t) => <Radio key={t.teacher_id} name="teacher_id" value={t.teacher_id} label={t.teacher_name} />)}
              </fieldset>
            ) : <p className="text-sm">Pengajar: <b>{teachers[0]?.teacher_name}</b><input type="hidden" name="teacher_id" value={teachers[0]?.teacher_id ?? ""} /></p>}
            {!moving && <Field label="Ada yang ingin kamu sampaikan ke pengajar? (opsional)"><textarea name="catatan" rows={2} maxLength={500} className={`${inputClass} py-2`} /></Field>}
            <SubmitButton variant="cta" className="w-full sm:w-auto">{moving ? "Pindahkan ke jadwal ini" : offer!.price_idr ? `Pesan & bayar ${idr(offer!.price_idr)}` : "Pesan trial"}</SubmitButton>
            {!moving && <p className="text-sm text-muted">{offer!.credit_days > 0 && `Biaya trial dipotong dari kelas pertamamu bila kamu mendaftar paling lambat ${offer!.credit_days} hari setelah trial. `}Ganti jadwal atau batal paling lambat {freeHours} jam sebelumnya.</p>}
          </ActionForm>
        )}
      </Card>
      {moving ? <Link href="/belajar/trial" className="text-sm font-semibold text-brand hover:underline">← Tetap di jadwal sekarang</Link>
        : step > 0 ? <Link href={step === 2 ? qs({ slot: null }) : qs({ kondisi: null, hari: null })} className="text-sm font-semibold text-brand hover:underline">← Kembali</Link>
        : <p className="text-sm text-muted">Sudah tahu kelas yang cocok? <Link href="/program" className="font-semibold text-brand hover:underline">Langsung pilih kelas</Link></p>}
      {ask}
    </div>
  );
}
