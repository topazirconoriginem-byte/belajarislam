import Link from "next/link";
import { requireViewer, hasRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, buttonClass, Card, Empty, Field, inputClass, PageHeader, Stat } from "@/components/ui";
import { fmtDateTime, label } from "@/lib/format";
import { bookPrivate, cancelBooking } from "../actions";

/** §5.4 / FR-BKG: kredit, pilih pengajar (aturan §5.5 ditegakkan di DB), pilih slot, jadwal tetap, pembatalan. */
export default async function PrivatPage({ searchParams }: PageProps<"/belajar/privat">) {
  const v = await requireViewer();
  const sp = await searchParams;
  const sb = await createClient();
  // Wali dapat booking untuk remaja yang ditautkan (FR-BKG-02)
  const { data: minors } = hasRole(v, "guardian")
    ? await sb.from("guardian_links").select("minor_user_id, profiles:minor_user_id(full_name)").eq("guardian_user_id", v.userId).eq("status", "active")
    : { data: [] };
  const learnerId = typeof sp.peserta === "string" ? sp.peserta : v.userId;
  const { data: learner } = await sb.from("profiles").select("id, full_name, learning_group, timezone").eq("id", learnerId).single();
  const tz = learner?.timezone ?? v.profile.timezone;

  const [{ data: balance }, { data: teachers }, { data: levels }, { data: bookings }, { data: products }] = await Promise.all([
    sb.rpc("credit_balance", { p_user: learnerId }),
    sb.from("teacher_profiles").select("user_id, display_name, bio, profiles!teacher_profiles_user_id_fkey!inner(learning_group)").eq("status", "active").eq("profiles.learning_group", learner?.learning_group ?? "ikhwan"),
    sb.from("levels").select("id, number, title").eq("status", "published").order("number"),
    sb.from("bookings").select("id, status, sessions(start_at, end_at), teacher_profiles(display_name)").eq("learner_id", learnerId).order("created_at", { ascending: false }).limit(20),
    sb.from("products").select("id, name, credits, price_idr").eq("kind", "private_credits").eq("active", true).order("credits"),
  ]);
  const teacherId = typeof sp.pengajar === "string" ? sp.pengajar : teachers?.[0]?.user_id;
  const from = new Date().toISOString().slice(0, 10);
  const { data: slots } = teacherId ? await sb.rpc("rpc_open_slots", { p_teacher: teacherId, p_from: from, p_days: 14, p_minutes: 60 }) : { data: [] };

  return (
    <div className="space-y-6">
      <PageHeader title="Privat 1-on-1" subtitle={learner && learnerId !== v.userId ? `Untuk ${learner.full_name}` : undefined}
        action={products?.[0] && <Link href={`/belajar/beli/${products[0].id}${learnerId !== v.userId ? `?peserta=${learnerId}` : ""}`} className={buttonClass("secondary")}>Isi ulang kredit</Link>} />
      {!!minors?.length && (
        <div className="flex flex-wrap gap-2 text-sm">
          <Link href="/belajar/privat" className={buttonClass(learnerId === v.userId ? "primary" : "secondary")}>Saya</Link>
          {minors.map((m) => <Link key={m.minor_user_id} href={`/belajar/privat?peserta=${m.minor_user_id}`} className={buttonClass(learnerId === m.minor_user_id ? "primary" : "secondary")}>{(m.profiles as unknown as { full_name: string }).full_name}</Link>)}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-3"><Stat label="Kredit sesi" value={(balance as number) ?? 0} hint="Kredit kedaluwarsa sesuai masa berlaku paket" /></div>

      <Card>
        <h2 className="font-semibold">1. Pilih pengajar</h2>
        <p className="text-xs text-muted">Hanya menampilkan pengajar yang memenuhi aturan penugasan.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {teachers?.map((t) => (
            <Link key={t.user_id} href={`/belajar/privat?pengajar=${t.user_id}${learnerId !== v.userId ? `&peserta=${learnerId}` : ""}`}
              className={`rounded-xl border p-3 text-sm ${t.user_id === teacherId ? "border-brand bg-brand-soft" : "border-line"}`}>
              <b>{t.display_name}</b><p className="line-clamp-2 text-muted">{t.bio}</p>
            </Link>
          ))}
        </div>
      </Card>

      <Card>
        <h2 className="mb-3 font-semibold">2. Pilih slot (14 hari ke depan)</h2>
        {!(slots as unknown[])?.length ? <Empty>Tidak ada slot tersedia untuk pengajar ini.</Empty> : (
          <ActionForm action={bookPrivate}>
            <input type="hidden" name="teacher_id" value={teacherId} />
            <input type="hidden" name="learner_id" value={learnerId} />
            <Field label="Level"><select name="level_id" className={inputClass}>{levels?.map((l) => <option key={l.id} value={l.id}>Level {l.number} — {l.title}</option>)}</select></Field>
            <fieldset className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-4">
              {(slots as { start_at: string }[]).map((s) => (
                <label key={s.start_at} className="flex min-h-11 items-center gap-2 rounded-xl border border-line px-2 text-xs has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
                  <input type="radio" name="start_at" value={s.start_at} required /> {fmtDateTime(s.start_at, tz, { timeZoneName: undefined })}
                </label>
              ))}
            </fieldset>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="recurring" /> Jadwal tetap setiap minggu selama
              <select name="weeks" className="rounded-lg border border-line bg-surface px-2 py-1">{[2, 4, 8, 12].map((w) => <option key={w}>{w}</option>)}</select> minggu</label>
            <input type="hidden" name="minutes" value="60" />
            <SubmitButton>Booking</SubmitButton>
          </ActionForm>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 font-semibold">Booking saya</h2>
        <p className="mb-2 text-xs text-muted">Batal ≥12 jam sebelum sesi: kredit kembali. Kurang dari 12 jam atau tidak hadir: kredit hangus.</p>
        <ul className="divide-y divide-line">
          {bookings?.map((b) => {
            const s = b.sessions as unknown as { start_at: string };
            return (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>{fmtDateTime(s.start_at, tz)} · {(b.teacher_profiles as unknown as { display_name: string }).display_name}</span>
                <span className="flex items-center gap-2"><Badge tone={b.status === "booked" ? "neutral" : b.status === "completed" ? "ok" : "warn"}>{label(b.status)}</Badge>
                  {b.status === "booked" && new Date(s.start_at) > new Date() && (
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
