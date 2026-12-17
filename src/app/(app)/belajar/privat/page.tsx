import Link from "next/link";
import { redirect } from "next/navigation";
import { requireViewer, hasRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, buttonClass, Card, cx, Empty, Field, inputClass, Notice, PageHeader } from "@/components/ui";
import { Stepper } from "@/components/tabs";
import { AUDIENCE_LABEL, fmtDateTime, label, levelLabel, nowMs, WEEKDAYS } from "@/lib/format";
import { FAMILY_ENABLED, PRIVATE_CREDITS_ENABLED } from "@/lib/features";
import { settingNumbers } from "@/lib/settings";
import { bookPrivate, cancelBooking } from "../actions";

type Pkg = { product_id: string; level_id: string | null; name: string; audience: string; max_participants: number; session_minutes: number | null; remaining: number; expires_at: string | null };

/**
 * §5.4 / FR-BKG: wizard 3 langkah — pilih pengajar (aturan §5.5 di DB) → pilih waktu per hari → konfirmasi.
 * Paket privat dinamis: durasi dari paket; paket keluarga/grup dapat memilih beberapa peserta (diri sendiri + anak).
 */
export default async function PrivatPage({ searchParams }: PageProps<"/belajar/privat">) {
  if (!PRIVATE_CREDITS_ENABLED) redirect("/program?format=privat");
  const v = await requireViewer();
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const sb = await createClient();
  // Wali dapat booking untuk remaja yang ditautkan (FR-BKG-02)
  const { data: minors } = hasRole(v, "guardian")
    ? await sb.from("guardian_links").select("minor_user_id, profiles:minor_user_id(full_name)").eq("guardian_user_id", v.userId).eq("status", "active")
    : { data: [] };
  const learnerId = one("peserta") || v.userId;
  const { data: learner } = await sb.from("profiles").select("id, full_name, learning_group, timezone, account_type").eq("id", learnerId).single();
  const tz = learner?.timezone ?? v.profile.timezone;

  const [{ data: balance }, { data: teachers }, { data: levels }, { data: bookings }, durations] = await Promise.all([
    sb.rpc("credit_balance", { p_user: learnerId }),
    sb.from("teacher_profiles").select("user_id, display_name, bio, profiles!teacher_profiles_user_id_fkey!inner(learning_group)").eq("status", "active").eq("profiles.learning_group", learner?.learning_group ?? "ikhwan"),
    sb.from("levels").select("id, number, title, track, segment, session_count, programs(title, sort_order)").eq("status", "published").neq("outcomes", "[]").order("number"),
    sb.from("bookings").select("id, status, sessions(start_at, end_at), teacher_profiles(display_name)").eq("learner_id", learnerId).order("created_at", { ascending: false }).limit(20),
    settingNumbers(sb, "private.session_minutes", [60]),
  ]);
  // Kurikulum sesuai usia peserta, dikelompokkan per program (remaja memakai kurikulum dewasa)
  const segment = (learner?.account_type as string | undefined) === "child" ? "child" : "adult";
  type LvlOpt = { id: string; number: number; title: string; track: string; segment: string | null; session_count: number; programs: { title: string; sort_order: number } | null };
  const byProgram = new Map<string, LvlOpt[]>();
  for (const l of ((levels ?? []) as unknown as LvlOpt[]).filter((x) => !x.segment || x.segment === segment).sort((a, b) => (a.programs?.sort_order ?? 0) - (b.programs?.sort_order ?? 0))) {
    const k = l.programs?.title ?? "Lainnya";
    byProgram.set(k, [...(byProgram.get(k) ?? []), l]);
  }
  const { data: pkData } = await sb.rpc("rpc_my_private_packages", { p_learner: learnerId });
  const pkgs = (pkData ?? []) as Pkg[];
  const pkg = pkgs.find((p) => p.product_id === one("paket")) ?? pkgs[0] ?? null;
  const minutes = pkg?.session_minutes ?? (durations.includes(Number(one("durasi"))) ? Number(one("durasi")) : durations.includes(60) ? 60 : durations[0]);
  // Calon peserta tambahan (paket > 1 orang): diri sendiri (bila booking atas nama anak) + anak/remaja yang diwakili
  const extra = [
    ...(learnerId !== v.userId && hasRole(v, "learner") ? [{ id: v.userId, name: `${v.profile.full_name} (saya)` }] : []),
    ...(minors ?? []).filter((m) => m.minor_user_id !== learnerId).map((m) => ({ id: m.minor_user_id, name: (m.profiles as unknown as { full_name: string }).full_name })),
  ];
  const teacher = teachers?.find((t) => t.user_id === one("pengajar"));
  const from = new Date().toISOString().slice(0, 10);
  const { data: slotData } = teacher ? await sb.rpc("rpc_open_slots", { p_teacher: teacher.user_id, p_from: from, p_days: 14, p_minutes: minutes }) : { data: [] };
  const slots = (slotData ?? []) as { start_at: string }[];

  // Kelompokkan slot per hari menurut zona waktu peserta
  const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
  const byDay = new Map<string, string[]>();
  for (const s of slots) {
    const k = dayFmt.format(new Date(s.start_at));
    byDay.set(k, [...(byDay.get(k) ?? []), s.start_at]);
  }
  const days = [...byDay.keys()];
  const day = byDay.has(one("hari")) ? one("hari") : days[0];
  const slot = slots.some((s) => s.start_at === one("slot")) ? one("slot") : "";
  const step = !teacher ? 0 : !slot ? 1 : 2;
  const qs = (patch: Record<string, string | null>) => {
    const base: Record<string, string | null> = { peserta: learnerId !== v.userId ? learnerId : null, paket: pkg?.product_id ?? null, pengajar: teacher?.user_id ?? null, durasi: String(minutes), hari: day ?? null, slot: slot || null };
    const u = new URLSearchParams();
    for (const [k, val] of Object.entries({ ...base, ...patch })) if (val) u.set(k, val);
    return `/belajar/privat?${u}`;
  };
  const time = (iso: string) => new Intl.DateTimeFormat("id-ID", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  const credits = pkg ? pkg.remaining : (balance as number) ?? 0;
  const buyHref = `/program?format=privat${learnerId !== v.userId ? `&peserta=${learnerId}` : ""}`;
  // Paket terikat satu kelas silabus → kelas tidak perlu dipilih lagi (ditegakkan di rpc_book_private)
  const pkgLevel = pkg?.level_id ? ((levels ?? []) as unknown as LvlOpt[]).find((l) => l.id === pkg.level_id) : undefined;
  const now = nowMs();

  return (
    <div className="space-y-6">
      <PageHeader title="Kelas privat" subtitle={<>{learner && learnerId !== v.userId ? `Untuk ${learner.full_name} · ` : ""}{pkg ? `${pkg.name} · ` : ""}Sisa kredit: <b>{credits} sesi</b></>}
        action={<Link href={buyHref} className={buttonClass("secondary")}>Beli paket privat</Link>} />
      {!!minors?.length && (
        <div className="flex flex-wrap gap-2 text-sm">
          <Link href="/belajar/privat" className={buttonClass(learnerId === v.userId ? "primary" : "secondary")}>Saya</Link>
          {minors.map((m) => <Link key={m.minor_user_id} href={`/belajar/privat?peserta=${m.minor_user_id}`} className={buttonClass(learnerId === m.minor_user_id ? "primary" : "secondary")}>{(m.profiles as unknown as { full_name: string }).full_name}</Link>)}
        </div>
      )}
      {pkgs.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 text-sm"><span className="text-muted">Paket:</span>
          {pkgs.map((p) => <Link key={p.product_id} href={qs({ paket: p.product_id, hari: null, slot: null })} className={buttonClass(pkg?.product_id === p.product_id ? "primary" : "secondary")}>{p.name} · sisa {p.remaining}</Link>)}
        </div>
      )}
      {credits <= 0 && <Notice tone="warn">Belum ada sisa sesi privat. <Link href={buyHref} className="font-semibold underline">Pilih kelas untuk privat</Link> dulu agar bisa booking.</Notice>}

      <Card className="space-y-5">
        <Stepper steps={["Pilih pengajar", "Pilih waktu", "Konfirmasi"]} current={step} />

        {step === 0 && (
          <div>
            <p className="mb-3 text-sm text-muted">Yang tampil hanya pengajar yang sesuai aturan penugasan (sesama jenis{FAMILY_ENABLED && "; untuk remaja, pengajar yang lulus pelatihan perlindungan anak"}).</p>
            {!teachers?.length && <Empty>Belum ada pengajar tersedia.</Empty>}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {teachers?.map((t) => (
                <Link key={t.user_id} href={qs({ pengajar: t.user_id, hari: null, slot: null })} className="rounded-2xl border border-line p-4 hover:border-brand hover:bg-brand-soft">
                  <b>{t.display_name}</b><p className="mt-1 line-clamp-3 text-sm text-muted">{t.bio}</p>
                  <span className="mt-2 inline-block text-sm font-semibold text-brand">Pilih →</span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {step === 1 && teacher && (
          <div className="space-y-4">
            <p className="text-sm">Pengajar: <b>{teacher.display_name}</b> · <Link href={qs({ pengajar: null, hari: null, slot: null })} className="text-brand underline">ganti</Link></p>
            {!pkg?.session_minutes && durations.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 text-sm"><span className="text-muted">Durasi:</span>
                {durations.map((d) => <Link key={d} href={qs({ durasi: String(d), hari: null, slot: null })} className={cx("rounded-full border px-3 py-1", d === minutes ? "border-brand bg-brand-soft font-semibold" : "border-line")}>{d} menit</Link>)}
              </div>
            )}
            {!days.length || !day ? <Empty>Tidak ada waktu kosong dalam 14 hari ke depan. Coba pengajar lain.</Empty> : <>
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Pilih hari">
                {days.map((d) => {
                  const [y, mo, dd] = d.split("-").map(Number);
                  const wd = new Date(Date.UTC(y, mo - 1, dd)).getUTCDay();
                  return (
                    <Link key={d} href={qs({ hari: d, slot: null })} aria-current={d === day ? "date" : undefined}
                          className={cx("flex min-w-16 flex-col items-center rounded-2xl border px-3 py-2 text-sm", d === day ? "border-brand bg-brand text-brand-ink" : "border-line")}>
                      <span className="text-xs">{WEEKDAYS[wd].slice(0, 3)}</span><b className="text-lg">{dd}</b><span className="text-[0.7rem] opacity-80">{byDay.get(d)!.length} slot</span>
                    </Link>
                  );
                })}
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {byDay.get(day)!.map((iso) => <Link key={iso} href={qs({ slot: iso })} className="flex min-h-11 items-center justify-center rounded-xl border border-line font-semibold tabular-nums hover:border-brand hover:bg-brand-soft">{time(iso)}</Link>)}
              </div>
            </>}
          </div>
        )}

        {step === 2 && teacher && (
          <ActionForm action={bookPrivate} className="space-y-4">
            <input type="hidden" name="teacher_id" value={teacher.user_id} />
            <input type="hidden" name="learner_id" value={learnerId} />
            <input type="hidden" name="start_at" value={slot} />
            <input type="hidden" name="minutes" value={minutes} />
            {pkg && <input type="hidden" name="product_id" value={pkg.product_id} />}
            <div className="rounded-2xl bg-brand-soft p-4">
              <p className="text-lg font-bold">{fmtDateTime(slot, tz)}</p>
              <p className="text-sm text-muted">{minutes} menit bersama {teacher.display_name} · memakai 1 kredit</p>
              <Link href={qs({ slot: null })} className="text-sm text-brand underline">ganti waktu</Link>
            </div>
            {pkg?.level_id ? <><input type="hidden" name="level_id" value={pkg.level_id} />{pkgLevel && <p className="text-sm">Kelas yang dipelajari: <b>{levelLabel(pkgLevel)}</b></p>}</> : <Field label="Kelas yang dipelajari"><select name="level_id" className={inputClass}>{[...byProgram].map(([program, ls]) => <optgroup key={program} label={program}>{ls.map((l) => <option key={l.id} value={l.id}>{levelLabel(l)} ({l.session_count} sesi)</option>)}</optgroup>)}</select></Field>}
            {pkg && pkg.max_participants > 1 && (
              <fieldset className="rounded-2xl border border-line p-3">
                <legend className="px-1 text-sm font-semibold">Peserta lain ({AUDIENCE_LABEL[pkg.audience] ?? pkg.audience}, maks {pkg.max_participants} orang termasuk {learner?.full_name})</legend>
                {!extra.length && <p className="text-sm text-muted">{FAMILY_ENABLED ? "Tambahkan profil anak di menu Anak & Wali, atau bagikan kode kelas (muncul setelah booking pertama) ke anggota keluarga dewasa." : "Bagikan kode kelas (muncul setelah booking pertama) ke peserta lain."}</p>}
                {extra.map((x) => <label key={x.id} className="flex items-center gap-2 py-1 text-sm"><input type="checkbox" name="participants" value={x.id} /> {x.name}</label>)}
              </fieldset>
            )}
            <label className="flex flex-wrap items-center gap-2 text-sm"><input type="checkbox" name="recurring" /> Ulangi di jam yang sama setiap minggu selama
              <select name="weeks" className="rounded-lg border border-line bg-surface px-2 py-1">{[2, 4, 8, 12].map((w) => <option key={w}>{w}</option>)}</select> minggu</label>
            <SubmitButton className="w-full sm:w-auto">Konfirmasi booking</SubmitButton>
          </ActionForm>
        )}
      </Card>

      <Card>
        <h2 className="mb-1 font-semibold">Jadwal privat saya</h2>
        <p className="mb-2 text-xs text-muted">Batal ≥12 jam sebelum sesi: kredit kembali. Kurang dari 12 jam atau tidak hadir: kredit hangus.</p>
        {!bookings?.length && <p className="text-sm text-muted">Belum ada booking.</p>}
        <ul className="divide-y divide-line">
          {bookings?.map((b) => {
            const s = b.sessions as unknown as { start_at: string };
            return (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>{fmtDateTime(s.start_at, tz)} · {(b.teacher_profiles as unknown as { display_name: string }).display_name}</span>
                <span className="flex items-center gap-2"><Badge tone={b.status === "booked" ? "neutral" : b.status === "completed" ? "ok" : "warn"}>{label(b.status)}</Badge>
                  {b.status === "booked" && new Date(s.start_at).getTime() > now && (
                    <ActionForm action={cancelBooking} className="inline"><input type="hidden" name="booking_id" value={b.id} /><SubmitButton variant="ghost">Batalkan</SubmitButton></ActionForm>
                  )}</span>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
