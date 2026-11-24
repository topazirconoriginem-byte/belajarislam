import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Field, inputClass } from "@/components/ui";
import type { ActionState } from "@/lib/errors";

export type SessionPlan = {
  seq: number; title: string; summary: string | null; objectives: string | null; body_md: string | null;
  lesson_ids: string[];
  topic_ids?: string[];
};
export type PlanTopicOption = { id: string; title: string; group: string };
export type PlanLessonOption = { id: string; title: string; module: string; status: string };

/** Editor rencana sesi 1..N — dipakai untuk template level (admin/konten) dan per kelas (admin/kelas/[id]). */
export function SessionPlanEditor({
  count, plans, lessons, action, hidden, dates, emptyHint, topics,
}: {
  count: number;
  plans: SessionPlan[];
  lessons: PlanLessonOption[];
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  hidden: Record<string, string>;
  dates?: Record<number, string>;
  emptyHint?: string;
  /** Topik silabus yang bisa ditautkan (PLAN Silabus Fase 1); tanpa prop ini pemilih tidak tampil. */
  topics?: PlanTopicOption[];
}) {
  const groups = topics ? [...new Set(topics.map((t) => t.group))] : [];
  const topicTitle = new Map((topics ?? []).map((t) => [t.id, t.title]));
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
                  {p?.topic_ids?.slice(0, 3).map((t) => topicTitle.get(t) && <Badge key={t}>{topicTitle.get(t)}</Badge>)}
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
                  {topics && (
                    <fieldset className="sm:col-span-2">
                      <input type="hidden" name="topics_present" value="1" />
                      <legend className="mb-1 text-sm font-medium">Topik silabus yang dibahas</legend>
                      <div className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-line p-2">
                        {groups.map((g) => (
                          <div key={g}>
                            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{g}</p>
                            <div className="grid gap-1 sm:grid-cols-2">
                              {topics.filter((t) => t.group === g).map((t) => (
                                <label key={t.id} className="flex items-start gap-2 text-sm">
                                  <input type="checkbox" name="topic_ids" value={t.id} defaultChecked={p?.topic_ids?.includes(t.id)} className="mt-1" />{t.title}
                                </label>
                              ))}
                            </div>
                          </div>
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
