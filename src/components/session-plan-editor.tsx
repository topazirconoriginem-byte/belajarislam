import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Field, inputClass } from "@/components/ui";
import type { ActionState } from "@/lib/errors";

export type SessionPlan = {
  seq: number; title: string; summary: string | null; objectives: string | null; body_md: string | null;
  lesson_ids: string[];
};
export type PlanLessonOption = { id: string; title: string; module: string; status: string };

/** Editor rencana sesi 1..N — dipakai untuk template level (admin/konten) dan per kelas (admin/kelas/[id]). */
export function SessionPlanEditor({
  count, plans, lessons, action, hidden, dates, emptyHint,
}: {
  count: number;
  plans: SessionPlan[];
  lessons: PlanLessonOption[];
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  hidden: Record<string, string>;
  dates?: Record<number, string>;
  emptyHint?: string;
}) {
  const bySeq = new Map(plans.map((p) => [p.seq, p]));
  const filled = Array.from({ length: count }, (_, i) => i + 1).filter((s) => bySeq.has(s)).length;
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted">{filled} dari {count} sesi sudah berisi materi.{emptyHint ? ` ${emptyHint}` : ""}</p>
      <ol className="space-y-2">
        {Array.from({ length: count }, (_, i) => i + 1).map((seq) => {
          const p = bySeq.get(seq);
          return (
            <li key={seq}>
              <details className="rounded-2xl border border-line bg-surface p-3">
                <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
                  <span className="grid size-7 place-items-center rounded-full bg-brand-soft text-xs font-bold tabular-nums text-brand">{seq}</span>
                  <b>{p?.title ?? `Sesi ${seq}`}</b>
                  {!p && <Badge tone="warn">belum diisi</Badge>}
                  {p && p.lesson_ids.length > 0 && <span className="text-xs text-muted">{p.lesson_ids.length} materi tertaut</span>}
                  {dates?.[seq] && <span className="ml-auto text-xs text-muted">{dates[seq]}</span>}
                </summary>
                <ActionForm action={action} className="mt-3 grid gap-2 sm:grid-cols-2">
                  {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
                  <input type="hidden" name="seq" value={seq} />
                  <Field label="Judul sesi"><input name="title" defaultValue={p?.title ?? ""} placeholder={`mis. Makharijul huruf — tenggorokan`} className={inputClass} /></Field>
                  <Field label="Ringkasan" hint="Terlihat murid sejak awal"><input name="summary" defaultValue={p?.summary ?? ""} className={inputClass} /></Field>
                  <div className="sm:col-span-2"><Field label="Tujuan/target sesi"><textarea name="objectives" rows={2} defaultValue={p?.objectives ?? ""} className={`${inputClass} py-2`} /></Field></div>
                  <div className="sm:col-span-2"><Field label="Materi sesi" hint="Terbuka bagi murid menjelang sesi dimulai"><textarea name="body" rows={5} defaultValue={p?.body_md ?? ""} className={`${inputClass} py-2`} /></Field></div>
                  {lessons.length > 0 && (
                    <fieldset className="sm:col-span-2">
                      <legend className="mb-1 text-sm font-medium">Tautkan materi mandiri</legend>
                      <div className="grid max-h-48 gap-1 overflow-y-auto rounded-xl border border-line p-2 sm:grid-cols-2">
                        {lessons.map((l) => (
                          <label key={l.id} className="flex items-start gap-2 text-sm">
                            <input type="checkbox" name="lesson_ids" value={l.id} defaultChecked={p?.lesson_ids.includes(l.id)} className="mt-1" />
                            <span>{l.title} <span className="text-xs text-muted">· {l.module}{l.status !== "published" ? " · belum terbit" : ""}</span></span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  )}
                  <div className="flex items-center gap-3 sm:col-span-2">
                    <SubmitButton variant="secondary">Simpan sesi {seq}</SubmitButton>
                    {hidden.level_id && p && <span className="text-xs text-muted">Kosongkan judul lalu simpan untuk menghapus.</span>}
                  </div>
                </ActionForm>
              </details>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
