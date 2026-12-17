import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, buttonClass, Card, Field, inputClass, PageHeader } from "@/components/ui";
import { levelName } from "@/lib/curriculum";
import { fmtDateTime, nowMs } from "@/lib/format";
import { startLabel, TRIAL_LABEL, TRIAL_TONE, type TrialStatus } from "@/lib/trial";
import { submitTrialResult } from "../../actions";

export type TrialForTeacher = {
  id: string; status: TrialStatus; intake: { kondisi?: string; catatan?: string }; program_id: string; result_note: string | null; recommended_format: string | null;
  profiles: { full_name: string } | null; programs: { title: string } | null; levels: { title: string } | null; classes: { title: string } | null;
};

/** Sesi trial: kondisi peserta → masuk Zoom → saran kelas. Tidak ada skor rubrik. */
export async function TrialSession({ trial, session, tz }: { trial: TrialForTeacher; session: { id: string; start_at: string; end_at: string }; tz: string }) {
  const sb = await createClient();
  const started = new Date(session.start_at).getTime() <= nowMs();
  const open = trial.status === "scheduled" && started;
  const { data: levels } = open
    ? await sb.from("levels").select("id, title").eq("program_id", trial.program_id).eq("status", "published").eq("track", "standard").eq("segment", "adult").neq("outcomes", "[]").order("number")
    : { data: [] };
  const { data: classes } = levels?.length
    ? await sb.from("classes").select("id, title, level_id").eq("format", "group").eq("purpose", "regular").in("status", ["open", "confirmed"]).in("level_id", levels.map((l) => l.id)).order("starts_on")
    : { data: [] };
  const radio = "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-line px-3 text-sm font-medium has-[:checked]:border-brand has-[:checked]:bg-brand-soft";

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={`Trial · ${trial.profiles?.full_name ?? "Peserta"}`} subtitle={`${trial.programs?.title ?? ""} · ${fmtDateTime(session.start_at, tz)}`} />
      <Card className="space-y-4">
        <Badge tone={TRIAL_TONE[trial.status]}>{TRIAL_LABEL[trial.status]}</Badge>
        <dl className="grid gap-x-3 gap-y-1 text-sm sm:grid-cols-[9rem_1fr] sm:gap-y-3">
          <dt className="text-muted">Kondisi peserta</dt><dd className="font-medium">{startLabel(trial.intake.kondisi) ?? "Belum diisi"}</dd>
          {trial.intake.catatan && <><dt className="text-muted">Pesan peserta</dt><dd>{trial.intake.catatan}</dd></>}
        </dl>
        {trial.status === "scheduled" && <a href={`/api/sesi/${session.id}/masuk`} className={buttonClass(open ? "secondary" : "cta")}>Masuk Zoom</a>}
      </Card>

      {trial.status === "scheduled" && !started && (
        <Card className="space-y-2 text-sm">
          <h2 className="text-base font-semibold">Susunan trial</h2>
          <ol className="list-decimal space-y-1 pl-5 text-muted">
            <li>Kenalan dan tanyakan tujuan belajarnya.</li>
            <li>Minta peserta membaca atau menjawab sesuai kondisinya. Beri contoh, lalu minta diulang.</li>
            <li>Sampaikan kelas yang cocok dan jawab pertanyaan.</li>
          </ol>
          <p className="text-muted">Form saran kelas terbuka setelah trial dimulai.</p>
        </Card>
      )}

      {open && <>
        <Card>
          <h2 className="mb-3 font-semibold">Saran kelas</h2>
          <ActionForm action={submitTrialResult}>
            <input type="hidden" name="trial_id" value={trial.id} /><input type="hidden" name="present" value="1" />
            <Field label="Kelas yang disarankan">
              <select name="level_id" required defaultValue="" className={inputClass}><option value="" disabled>Pilih kelas</option>{levels?.map((l) => <option key={l.id} value={l.id}>{levelName(l.title)}</option>)}</select>
            </Field>
            <fieldset className="space-y-2">
              <legend className="mb-1 text-sm font-semibold">Bentuk belajar</legend>
              <label className={radio}><input type="radio" name="choice" value="group" defaultChecked /> Kelompok, jadwal dipilih peserta</label>
              {classes?.map((c) => <label key={c.id} className={radio}><input type="radio" name="choice" value={`kelas:${c.id}`} /> {levelName(levels!.find((l) => l.id === c.level_id)!.title)}: {c.title}</label>)}
              <label className={radio}><input type="radio" name="choice" value="private" /> Privat 1-on-1</label>
            </fieldset>
            <Field label="Catatan untuk peserta" hint="Apa yang sudah baik dan apa yang perlu dilatih lebih dulu">
              <textarea name="note" required rows={4} maxLength={2000} className={`${inputClass} py-2`} />
            </Field>
            <SubmitButton variant="cta">Kirim ke peserta</SubmitButton>
          </ActionForm>
        </Card>
        <details className="rounded-3xl border border-line bg-surface p-4 sm:p-6">
          <summary className="cursor-pointer font-semibold">Peserta tidak hadir</summary>
          <ActionForm action={submitTrialResult} className="mt-3 space-y-3">
            <input type="hidden" name="trial_id" value={trial.id} /><input type="hidden" name="present" value="0" />
            <Field label="Catatan (opsional)"><input name="note" maxLength={500} placeholder="Mis. ditunggu 15 menit" className={inputClass} /></Field>
            <SubmitButton variant="secondary">Catat tidak hadir</SubmitButton>
          </ActionForm>
        </details>
      </>}

      {trial.levels && (
        <Card className="space-y-2">
          <h2 className="font-semibold">Saran yang dikirim</h2>
          <p><b>{levelName(trial.levels.title)}</b> · {trial.classes?.title ?? (trial.recommended_format === "private" ? "privat 1-on-1" : "kelompok")}</p>
          {trial.result_note && <p className="text-muted">{trial.result_note}</p>}
        </Card>
      )}
    </div>
  );
}
