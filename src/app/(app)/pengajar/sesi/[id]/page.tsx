import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { FAMILY_ENABLED } from "@/lib/features";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import Link from "next/link";
import { buttonClass, Card, Field, inputClass, Notice, PageHeader } from "@/components/ui";
import { Stepper } from "@/components/tabs";
import { fmtDateTime, label } from "@/lib/format";
import { TrialSession, type TrialForTeacher } from "./trial-session";
import { completeSession, createAssignment, markAttendance, setMeetingLink } from "../../actions";

const OPTS = ["present", "late", "excused", "absent"] as const;

/** FR-LIVE-05/07: presensi + nilai & catatan per peserta + catatan sesi (+ tugas setoran bila fitur aktif). */
export default async function SesiPage({ params, searchParams }: PageProps<"/pengajar/sesi/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const v = await requireRole("teacher", "admin");
  const sb = await createClient();
  const { data: s } = await sb.from("sessions").select("id, class_id, seq, start_at, end_at, status, notes, assignment_note, classes(title, segment)").eq("id", id).maybeSingle();
  if (!s) notFound();
  const { data: trial } = await sb.from("trials").select("id, status, intake, program_id, result_note, recommended_format, profiles:user_id(full_name), programs(title), levels:recommended_level_id(title), classes:recommended_class_id(title)").eq("session_id", id).maybeSingle();
  if (trial) return <TrialSession trial={trial as unknown as TrialForTeacher} session={s} tz={v.profile.timezone} />;
  const [{ data: members }, { data: att }, { data: plan }] = await Promise.all([
    sb.from("class_members").select("user_id, profiles:user_id(full_name)").eq("class_id", s.class_id).in("status", ["active", "completed"]),
    sb.from("attendance").select("user_id, status, score, teacher_note").eq("session_id", id),
    s.seq ? sb.from("class_session_plans").select("title, summary, objectives, body_md, class_session_plan_lessons(sort_order, lessons(id, title))").eq("class_id", s.class_id).eq("seq", s.seq).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const attBy = new Map((att ?? []).map((a) => [a.user_id, a.status]));
  const gradeBy = new Map((att ?? []).map((a) => [a.user_id, a]));
  const recitationOn = !!(await sb.rpc("recitation_enabled_for", { p_class: s.class_id })).data;
  const cls = s.classes as unknown as { title: string; segment: string };
  // Stepper: (1) link meeting → (2) presensi → (3) catatan & tutup. Default melanjutkan dari langkah yang belum selesai.
  const auto = s.status !== "scheduled" ? 2 : att?.length ? 2 : 0;
  const step = ["1", "2", "3"].includes(String(sp.langkah)) ? Number(sp.langkah) - 1 : auto;
  const go = (n: number) => `/pengajar/sesi/${id}?langkah=${n + 1}`;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={cls.title} subtitle={`${s.seq ? `Sesi ${s.seq} · ` : ""}${fmtDateTime(s.start_at, v.profile.timezone)} · ${label(s.status)}`} />
      {plan && (
        <details className="rounded-3xl border border-line bg-surface p-4" open={step === 0}>
          <summary className="cursor-pointer font-semibold">Materi sesi {s.seq}: {plan.title}</summary>
          <div className="mt-2 space-y-2 text-sm">
            {plan.summary && <p className="text-muted">{plan.summary}</p>}
            {plan.objectives && <p><b>Target:</b> {plan.objectives}</p>}
            {plan.body_md && <div className="whitespace-pre-line leading-relaxed">{plan.body_md}</div>}
            {(plan.class_session_plan_lessons as unknown as { sort_order: number; lessons: { id: string; title: string } | null }[]).length > 0 && (
              <ul className="list-disc pl-5">{(plan.class_session_plan_lessons as unknown as { sort_order: number; lessons: { id: string; title: string } | null }[])
                .sort((a, b) => a.sort_order - b.sort_order).map((x) => x.lessons && <li key={x.lessons.id}>{x.lessons.title}</li>)}</ul>
            )}
          </div>
        </details>
      )}
      {cls.segment === "child" && <Notice tone="warn">Kelas anak: orang tua mendampingi anak saat sesi. Sapa orang tua di awal, gunakan bahasa sederhana, dan jangan bertukar kontak pribadi.</Notice>}
      {cls.segment === "minor" && <Notice tone="warn">Kelas remaja: waiting room wajib aktif, share layar hanya host, chat privat peserta nonaktif. Jangan bertukar kontak pribadi.</Notice>}
      <Stepper steps={["Link meeting", "Presensi & nilai", "Catatan & tutup"]} current={step} />
      <nav className="flex gap-3 text-xs">{[0, 1, 2].map((n) => <Link key={n} href={go(n)} className={n === step ? "font-semibold text-brand" : "text-muted underline"}>Langkah {n + 1}</Link>)}</nav>
      {step === 0 && <>
      <Card>
        <h2 className="mb-2 font-semibold">Link meeting</h2>
        <p className="mb-2 text-xs text-muted">Link tidak pernah ditampilkan ke peserta; mereka masuk lewat tombol &quot;Masuk Kelas&quot; yang tercatat.</p>
        <ActionForm action={setMeetingLink} className="space-y-2">
          <input type="hidden" name="session_id" value={id} />
          <input name="join_url" type="url" required placeholder="https://zoom.us/j/..." className={inputClass} />
          <input name="host_url" type="url" placeholder="Link host (opsional)" className={inputClass} />
          <div className="flex flex-wrap gap-2"><SubmitButton variant="secondary">Simpan link</SubmitButton><Link href={go(1)} className={buttonClass("primary")}>Lanjut: presensi →</Link></div>
        </ActionForm>
      </Card>
      </>}
      {step === 1 && <>
      <Card>
        <h2 className="mb-1 font-semibold">Presensi & nilai sesi</h2>
        <p className="mb-3 text-xs text-muted">Semua sudah ditandai &quot;Hadir&quot;. Beri nilai 1–5 (1 perlu banyak bimbingan · 5 sangat baik) dan catatan singkat — tampil untuk peserta{FAMILY_ENABLED && "/orang tua"}.</p>
        <ActionForm action={markAttendance}>
          <input type="hidden" name="session_id" value={id} />
          <ul className="divide-y divide-line">
            {members?.map((m) => (
              <li key={m.user_id} className="space-y-2 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium">{(m.profiles as unknown as { full_name: string }).full_name}</span>
                  <div className="flex flex-wrap gap-1">
                    {OPTS.map((o) => (
                      <label key={o} className="flex min-h-9 items-center gap-1 rounded-lg border border-line px-2 text-xs has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
                        <input type="radio" name={`att:${m.user_id}`} value={o} defaultChecked={(attBy.get(m.user_id) ?? "present") === o} required /> {label(o)}
                      </label>
                    ))}
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-[8rem_1fr]">
                  <select name={`score:${m.user_id}`} defaultValue={gradeBy.get(m.user_id)?.score ?? ""} aria-label="Nilai sesi" className={inputClass}>
                    <option value="">Nilai —</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                  <input name={`note:${m.user_id}`} defaultValue={gradeBy.get(m.user_id)?.teacher_note ?? ""} maxLength={1000} placeholder={FAMILY_ENABLED ? "Catatan untuk peserta/orang tua (opsional)" : "Catatan untuk peserta (opsional)"} aria-label="Catatan" className={inputClass} />
                </div>
              </li>
            ))}
          </ul>
          <SubmitButton>Simpan presensi & nilai</SubmitButton>{!!att?.length && <Link href={go(2)} className={buttonClass("secondary", "ml-2")}>Lanjut: tutup sesi →</Link>}
        </ActionForm>
      </Card>
      </>}
      {step === 2 && <>
      {s.status === "scheduled" ? (
        <Card>
          <h2 className="mb-3 font-semibold">Tutup sesi</h2>
          <ActionForm action={completeSession}>
            <input type="hidden" name="session_id" value={id} />
            <Field label="Materi yang dibahas"><textarea name="notes" required rows={3} className={`${inputClass} py-2`} /></Field>
            {recitationOn && <Field label="Penjelasan tugas setoran"><textarea name="assignment_note" rows={2} className={`${inputClass} py-2`} /></Field>}
            <SubmitButton>Selesaikan sesi</SubmitButton>
          </ActionForm>
        </Card>
      ) : <Notice tone="ok">Sesi sudah {label(s.status).toLowerCase()}.</Notice>}
      </>}
      {s.notes && <Card><h2 className="font-semibold">Catatan sesi</h2><p className="text-sm">{s.notes}</p></Card>}
      {recitationOn && <details className="rounded-3xl border border-line bg-surface p-4 sm:p-6">
        <summary className="cursor-pointer font-semibold">Beri tugas rekam bacaan (setoran)</summary>
        <div className="mt-3">
        <ActionForm action={createAssignment}>
          <input type="hidden" name="class_id" value={s.class_id} /><input type="hidden" name="session_id" value={id} />
          <Field label="Judul"><input name="title" required className={inputClass} placeholder="Mis. QS Al-Mulk 1–5" /></Field>
          <Field label="Instruksi"><textarea name="instructions" rows={2} className={`${inputClass} py-2`} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Tenggat"><input name="due_at" type="datetime-local" className={inputClass} /></Field>
            <Field label="Durasi maks (menit)"><input name="max_minutes" type="number" min={1} max={15} defaultValue={5} className={inputClass} /></Field>
          </div>
          <SubmitButton variant="secondary">Kirim tugas</SubmitButton>
        </ActionForm>
        </div>
      </details>}
    </div>
  );
}
