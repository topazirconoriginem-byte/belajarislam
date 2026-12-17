import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Empty, Field, inputClass, Notice, PageHeader, Table, td } from "@/components/ui";
import { pickTab, Tabs } from "@/components/tabs";
import type { Progress } from "@/components/progress";
import { FAMILY_ENABLED, MEMORIZATION_ENABLED } from "@/lib/features";
import { COLLECTIONS, itemsForSegment, type MemoItem } from "@/components/memorization";
import { MemoCell } from "@/components/memo-cell";
import { COLLECTION_LABEL, type MemoStatus } from "@/lib/syllabus";
import { fmtDateTime, nowMs } from "@/lib/format";
import { criteriaText, OutcomeList, type OutcomeStatus } from "@/components/outcomes";
import { addTeacherNote, assignExam, postAnnouncement, recordOutcome, scoreLive, submitCompletion } from "../../actions";

const TABS = (["silabus", "capaian", "nilai", "hafalan"] as const).filter((t) => MEMORIZATION_ENABLED || t !== "hafalan");
const SCALE = ["", "Belum", "Berkembang", "Cakap", "Mahir"];
type Comp = { id: string; name: string; sort_order: number; parent_id: string | null; domain: string };

/** FR-ASM-05 gradebook + penilaian live, matriks hafalan, dan cakupan silabus kelas (PLAN Silabus Fase 2/3/6). */
export default async function GradebookPage({ params, searchParams }: PageProps<"/pengajar/kelas/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const tab = pickTab(sp.tab, TABS, "silabus");
  const v = await requireRole("teacher", "musyrif", "admin");
  const sb = await createClient();
  const { data: c } = await sb.from("classes").select("id, title, level_id, segment, levels(number, title)").eq("id", id).maybeSingle();
  if (!c) notFound();
  const { data: members } = await sb.from("class_members").select("user_id, profiles:user_id(full_name)").eq("class_id", id).in("status", ["active", "completed"]);
  const name = (m: { profiles: unknown }) => (m.profiles as { full_name: string }).full_name;

  return (
    <div className="space-y-5">
      <PageHeader title={c.title} subtitle="Keterlibatan dan Penguasaan ditampilkan terpisah." />
      <Tabs base={`/pengajar/kelas/${id}`} active={tab} tabs={[{ key: "silabus", label: "Pertemuan & silabus" }, { key: "capaian", label: "Uji capaian" }, { key: "nilai", label: "Catatan & nilai" }, ...(MEMORIZATION_ENABLED ? [{ key: "hafalan", label: "Hafalan" }] : [])]} />
      {!members?.length && <Empty>Belum ada peserta aktif.</Empty>}
      {tab === "nilai" && <Grades classId={id} levelId={c.level_id} members={members ?? []} name={name} tz={v.profile.timezone} />}
      {tab === "capaian" && <Outcomes classId={id} members={members ?? []} name={name} />}
      {tab === "hafalan" && members?.length ? <Memo classId={id} segment={c.segment} members={members} name={name} group={typeof sp.grup === "string" ? sp.grup : "doa"} /> : null}
      {tab === "silabus" && <SyllabusProgress classId={id} />}
    </div>
  );
}

type Member = { user_id: string; profiles: unknown };
type SB = Awaited<ReturnType<typeof createClient>>;

async function Grades({ classId, levelId, members, name, tz }: { classId: string; levelId: string; members: Member[]; name: (m: Member) => string; tz: string }) {
  const sb: SB = await createClient();
  const [{ data: lcs }, { data: exams }, { data: sessions }] = await Promise.all([
    sb.from("level_competencies").select("competency_id, competencies(id, name, sort_order, parent_id, domain)").eq("level_id", levelId),
    sb.from("level_exams").select("learner_id, status, attempt").eq("class_id", classId),
    sb.from("sessions").select("id, seq, start_at").eq("class_id", classId).neq("status", "cancelled").lte("start_at", new Date(nowMs() + 30 * 60_000).toISOString()).order("start_at", { ascending: false }).limit(6),
  ]);
  const recitationOn = !!(await sb.rpc("recitation_enabled_for", { p_class: classId })).data;
  const compList = (lcs ?? []).map((x) => x.competencies as unknown as Comp).sort((a, b) => a.sort_order - b.sort_order);
  // Sub-kompetensi (mis. bab tajwid) dari induk yang ada di rubrik bisa dinilai terpisah
  const parentIds = compList.map((x) => x.id);
  const { data: subs } = parentIds.length ? await sb.from("competencies").select("id, name, sort_order, parent_id, domain").in("parent_id", parentIds).eq("active", true).order("sort_order") : { data: [] };
  const scorable = [...compList, ...((subs ?? []) as Comp[])];
  const rows = await Promise.all(members.map(async (m) => ({ m, p: (await sb.rpc("fn_class_progress", { p_class: classId, p_learner: m.user_id })).data as Progress })));

  return (
    <>
      <Table head={["Peserta", "Keterlibatan", "Penguasaan", ...compList.map((x) => x.name), "Ujian"]}>
        {rows.map(({ m, p }) => (
          <tr key={m.user_id}>
            <td className={td}>{name(m)}</td>
            <td className={td}>{p?.engagement.pct ?? "–"}%</td>
            <td className={td}>{p?.mastery.pct ?? "–"}%</td>
            {compList.map((x) => {
              const cc = p?.mastery.competencies.find((k) => k.competency_id === x.id);
              return <td key={x.id} className={td} title={cc?.trend.join(" → ")}>{cc?.score ?? "–"}</td>;
            })}
            <td className={td}>{exams?.filter((e) => e.learner_id === m.user_id).map((e) => `#${e.attempt} ${e.status}`).join(", ") || "–"}</td>
          </tr>
        ))}
      </Table>
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="mb-1 font-semibold">Nilai kompetensi saat sesi</h2>
          <p className="mb-3 text-sm text-muted">Untuk praktik wudhu/shalat, hafalan, pemahaman, atau bab tajwid yang didengar langsung — tanpa rekaman. Skor 1–4; kosongkan yang tidak dinilai.</p>
          {!scorable.length ? <Notice>Rubrik level ini belum punya kompetensi.</Notice> : !sessions?.length ? <Notice>Belum ada sesi yang berlangsung.</Notice> : (
            <ActionForm action={scoreLive}>
              <input type="hidden" name="class_id" value={classId} />
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="Peserta"><select name="learner_id" className={inputClass}>{members.map((m) => <option key={m.user_id} value={m.user_id}>{name(m)}</option>)}</select></Field>
                <Field label="Sesi"><select name="session_id" className={inputClass}>{sessions.map((s) => <option key={s.id} value={s.id}>Sesi {s.seq ?? "?"} · {fmtDateTime(s.start_at, tz)}</option>)}</select></Field>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {scorable.map((x) => (
                  <Field key={x.id} label={x.parent_id ? `↳ ${x.name}` : x.name}>
                    <select name={`c:${x.id}`} defaultValue="" className={inputClass}><option value="">—</option>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} · {SCALE[n]}</option>)}</select>
                  </Field>
                ))}
              </div>
              <SubmitButton variant="secondary">Simpan nilai</SubmitButton>
            </ActionForm>
          )}
        </Card>
        {recitationOn && <Card>
          <h2 className="mb-3 font-semibold">Tugaskan ujian level (munaqasyah)</h2>
          <ActionForm action={assignExam}>
            <input type="hidden" name="class_id" value={classId} />
            <fieldset className="space-y-1">{members.map((m) => <label key={m.user_id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="learner" value={m.user_id} /> {name(m)}</label>)}</fieldset>
            <Field label="Tenggat"><input name="due_at" type="datetime-local" required className={inputClass} /></Field>
            <Field label="Instruksi"><textarea name="instructions" rows={2} className={`${inputClass} py-2`} /></Field>
            <SubmitButton>Tugaskan</SubmitButton>
          </ActionForm>
        </Card>}
        <Card>
          <h2 className="mb-3 font-semibold">Catatan peserta</h2>
          <ActionForm action={addTeacherNote}>
            <input type="hidden" name="class_id" value={classId} />
            <Field label="Peserta"><select name="learner_id" className={inputClass}>{members.map((m) => <option key={m.user_id} value={m.user_id}>{name(m)}</option>)}</select></Field>
            <Field label="Catatan"><textarea name="body" required rows={3} className={`${inputClass} py-2`} /></Field>
            {FAMILY_ENABLED && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="shared" /> Bagikan ringkasan ke wali (peserta anak/remaja)</label>}
            <SubmitButton variant="secondary">Simpan</SubmitButton>
          </ActionForm>
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold">Pengumuman kelas</h2>
          <ActionForm action={postAnnouncement}>
            <input type="hidden" name="class_id" value={classId} />
            <input name="title" required placeholder="Judul" className={inputClass} />
            <textarea name="body" required rows={2} placeholder="Isi pengumuman" className={`${inputClass} py-2`} />
            <SubmitButton variant="secondary">Kirim</SubmitButton>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}

/** Uji capaian per bidang (docs/SILABUS_Dewasa.md): dicatat langsung tanpa rekaman, lalu diajukan ke pengawas mutu. */
async function Outcomes({ classId, members, name }: { classId: string; members: Member[]; name: (m: Member) => string }) {
  const sb: SB = await createClient();
  const [rows, { data: exams }] = await Promise.all([
    Promise.all(members.map(async (m) => ({ m, items: ((await sb.rpc("rpc_outcome_status", { p_class: classId, p_learner: m.user_id })).data ?? []) as OutcomeStatus[] }))),
    sb.from("level_exams").select("learner_id, status").eq("class_id", classId).in("status", ["scored", "approved"]),
  ]);
  if (members.length && !rows.some((r) => r.items.length)) return <Empty>Kurikulum kelas ini belum punya capaian. Tim kurikulum dapat mengisinya di Konten &amp; Kurikulum.</Empty>;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {rows.map(({ m, items }) => {
        const st = exams?.find((e) => e.learner_id === m.user_id)?.status;
        return (
          <Card key={m.user_id} className="space-y-3">
            <h2 className="font-semibold">{name(m)}</h2>
            <OutcomeList items={items} />
            {st ? <Notice tone={st === "approved" ? "ok" : undefined}>{st === "approved" ? "Kelulusan sudah disetujui." : "Kelulusan diajukan, menunggu persetujuan pengawas mutu."}</Notice> : <>
              {items.map((o) => (
                <details key={o.key} className="rounded-2xl bg-bg px-3 py-2 text-sm">
                  <summary className="cursor-pointer font-semibold text-brand">{o.passed == null ? "Catat uji" : "Uji ulang"}: {o.title}</summary>
                  <ActionForm action={recordOutcome} className="mt-2 grid gap-2">
                    <input type="hidden" name="class_id" value={classId} /><input type="hidden" name="learner_id" value={m.user_id} /><input type="hidden" name="key" value={o.key} />
                    {o.method === "count" && <Field label={`Jumlah benar dari ${o.total}`} hint={criteriaText({ ...o, min: o.min_correct })}><input name="correct" type="number" min={0} max={o.total ?? 10} required className={inputClass} /></Field>}
                    {(o.method === "target" || o.practice) && (
                      <Field label={o.practice ? "Praktik" : "Target hafalan"}>
                        <select name="ok" required defaultValue="" className={inputClass}><option value="" disabled>Pilih hasil</option><option value="1">{o.practice ? "Tepat" : "Tercapai"}</option><option value="0">{o.practice ? "Belum tepat" : "Belum tercapai"}</option></select>
                      </Field>
                    )}
                    <Field label="Catatan (opsional)" hint={FAMILY_ENABLED ? "Terlihat oleh peserta dan walinya" : "Terlihat oleh peserta"}><input name="note" maxLength={1000} className={inputClass} /></Field>
                    <div><SubmitButton variant="secondary">Simpan hasil</SubmitButton></div>
                  </ActionForm>
                </details>
              ))}
              {items.length > 0 && items.every((o) => o.passed) && (
                <ActionForm action={submitCompletion}>
                  <input type="hidden" name="class_id" value={classId} /><input type="hidden" name="learner_id" value={m.user_id} />
                  <SubmitButton>Ajukan kelulusan</SubmitButton>
                </ActionForm>
              )}
            </>}
          </Card>
        );
      })}
    </div>
  );
}

async function Memo({ classId, segment, members, name, group }: { classId: string; segment: string; members: Member[]; name: (m: Member) => string; group: string }) {
  const sb: SB = await createClient();
  const col = (COLLECTIONS as readonly string[]).includes(group) ? group : "doa";
  const [{ data: items }, { data: prog }] = await Promise.all([
    sb.from("memorization_items").select("id, kind, collection, code, title, title_ar, quran_range, text_ar, translit, translation, source_note, segments, sort_order, text_reviewed_at").eq("active", true).eq("collection", col).order("sort_order"),
    sb.from("memorization_progress").select("user_id, item_id, status").in("user_id", members.map((m) => m.user_id)),
  ]);
  const list = itemsForSegment((items ?? []) as MemoItem[], segment);
  const st = new Map((prog ?? []).map((p) => [`${p.user_id}:${p.item_id}`, p.status as MemoStatus]));
  return (
    <div className="space-y-3">
      <nav className="flex flex-wrap gap-2" aria-label="Kelompok hafalan">
        {COLLECTIONS.map((c) => (
          <a key={c} href={`/pengajar/kelas/${classId}?tab=hafalan&grup=${c}`} aria-current={c === col ? "page" : undefined}
             className={`min-h-10 rounded-full border px-4 py-2 text-sm font-semibold ${c === col ? "border-brand bg-brand-soft" : "border-line"}`}>{COLLECTION_LABEL[c]}</a>
        ))}
      </nav>
      <p className="text-sm text-muted">Ubah status setelah mendengar hafalan peserta. &quot;Lancar&quot; dan &quot;Mutqin&quot; tercatat atas nama Anda dan terlihat {FAMILY_ENABLED ? "orang tua" : "peserta"}.</p>
      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[480px] text-sm">
          <thead className="bg-brand-soft text-left text-xs uppercase tracking-wide text-muted">
            <tr><th className="sticky left-0 bg-brand-soft px-3 py-2">Hafalan</th>{members.map((m) => <th key={m.user_id} className="px-2 py-2">{name(m).split(" ")[0]}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-line">
            {list.map((i) => (
              <tr key={i.id}>
                <td className="sticky left-0 bg-surface px-3 py-2 font-medium">{i.title}</td>
                {members.map((m) => (
                  <td key={m.user_id} className="px-2 py-1.5">
                    <MemoCell learnerId={m.user_id} itemId={i.id} status={st.get(`${m.user_id}:${i.id}`) ?? "belum"} label={`${i.title} — ${name(m)}`} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

async function SyllabusProgress({ classId }: { classId: string }) {
  const sb: SB = await createClient();
  const [{ data: prog }, { data: plans }] = await Promise.all([
    sb.rpc("rpc_class_syllabus_progress", { p_class: classId }),
    sb.from("class_session_plans").select("seq, title, class_session_plan_topics(syllabus_topics(title))").eq("class_id", classId).order("seq"),
  ]);
  const p = ((prog ?? []) as { sessions_done: number; sessions_total: number; topics_planned: number; topics_done: number; next_titles: string[] }[])[0];
  return (
    <div className="space-y-3">
      {p && <Card><p><b>{p.topics_done}/{p.topics_planned}</b> topik silabus terlaksana · {p.sessions_done}/{p.sessions_total} sesi selesai</p>{p.next_titles.length > 0 && <p className="mt-1 text-sm text-muted">Berikutnya: {p.next_titles.join(", ")}</p>}</Card>}
      {plans?.length ? (
        <Table head={["Sesi", "Judul", "Topik silabus"]}>
          {plans.map((x) => (
            <tr key={x.seq}>
              <td className={td}>{x.seq}</td>
              <td className={td}>{x.title}</td>
              <td className={td}>{(x.class_session_plan_topics as unknown as { syllabus_topics: { title: string } | null }[]).map((t) => t.syllabus_topics?.title).filter(Boolean).join(", ") || "–"}</td>
            </tr>
          ))}
        </Table>
      ) : <Empty>Kelas ini belum punya rencana sesi.</Empty>}
    </div>
  );
}
