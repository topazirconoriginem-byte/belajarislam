import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { settingBool } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, buttonClass, Card, Empty, Field, inputClass, PageHeader, Stat, Table, td } from "@/components/ui";
import { DashboardGrid, PrimaryAction, RailCard, type Primary } from "@/components/primary-action";
import { OutcomeList, type OutcomeStatus } from "@/components/outcomes";
import { fmtDateTime } from "@/lib/format";
import { decideExam, qaReview, reviewLesson } from "./actions";

type Ops = {
  fill_rate: number | null; not_met_pct: number | null; review_sla_pct: number | null; overdue_reviews: number;
  teacher_sla: { teacher: string; user_id: string; reviewed_30d: number; sla_pct: number | null; overdue: number; satisfaction: number | null }[];
};

/** §6.5 / FR-QA-01: SLA koreksi per pengajar, eskalasi, persetujuan ujian, sampel QA, review konten. */
export default async function MusyrifPage() {
  const v = await requireRole("musyrif");
  const sb = await createClient();
  const tz = v.profile.timezone;
  const [{ data: ops }, { data: overdue }, { data: exams }, { data: sample }, { data: lessons }] = await Promise.all([
    sb.rpc("rpc_report_operations"),
    sb.from("recitation_submissions").select("id, due_review_at, profiles:user_id(full_name), classes(title, teacher_id)").eq("status", "submitted").lt("due_review_at", new Date().toISOString()).order("due_review_at").limit(20),
    sb.from("level_exams").select("id, scored_by, scored_at, attempt, submission_id, class_id, learner_id, profiles:learner_id(full_name), classes(title)").eq("status", "scored").order("scored_at"),
    sb.from("recitation_reviews").select("id, submission_id, reviewer_id, outcome, summary, reviewed_at, recitation_submissions(classes(title))").order("reviewed_at", { ascending: false }).limit(40),
    sb.from("lessons").select("id, title, musyrif_reviewed_by, modules(title, levels(number))").eq("status", "in_review"),
  ]);
  const recitationOn = await settingBool(sb, "feature.recitation", false);
  const o = ops as Ops | null;
  const outcomes = new Map(await Promise.all((exams ?? []).map(async (e) =>
    [e.id, ((await sb.rpc("rpc_outcome_status", { p_class: e.class_id, p_learner: e.learner_id })).data ?? []) as OutcomeStatus[]] as const)));
  // FR-QA-02: sampel acak ±5% (minimal 1) dari koreksi terbaru untuk ditinjau
  const picks = (sample ?? []).filter((_, i) => (i * 7919) % 20 === 0).slice(0, 5);

  const mine = (exams ?? []).filter((e) => e.scored_by !== v.userId);
  const needMusyrif = (lessons ?? []).filter((l) => !l.musyrif_reviewed_by);
  const first = overdue?.[0];
  const primary: Primary =
    first ? { kind: "redo", title: `${overdue?.length} setoran lewat SLA koreksi`, body: `Tertua: ${(first.profiles as unknown as { full_name: string }).full_name} · ${(first.classes as unknown as { title: string }).title}. Hubungi pengajar atau ambil alih koreksi.`, href: `/pengajar/koreksi/${first.id}`, cta: "Tangani eskalasi" }
    : mine.length ? { kind: "approve", title: `${mine.length} kelulusan menunggu persetujuan`, body: "Periksa hasil uji capaian, lalu putuskan lulus/belum.", href: "#ujian", cta: "Tinjau" }
    : needMusyrif.length ? { kind: "review", title: `${needMusyrif.length} materi menunggu review musyrif`, body: "Periksa kesesuaian materi sebelum diteruskan ke peninjau akhir.", href: "#materi", cta: "Review materi" }
    : { kind: "idle", title: "Antrian mutu kosong. Alhamdulillah!", body: recitationOn ? "Gunakan waktu untuk meninjau sampel acak koreksi pengajar." : "Kelulusan dan materi baru akan muncul di sini.", href: recitationOn ? "#qa" : "/admin/konten?tab=silabus", cta: recitationOn ? "Sampel QA" : "Lihat silabus" };

  return (
    <div className="space-y-5">
      <PageHeader title="Dashboard Mutu" subtitle={recitationOn ? "Pastikan koreksi tepat waktu & sesuai rubrik." : "Persetujuan kelulusan dan tinjauan materi."} />
      <PrimaryAction action={primary} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {recitationOn && <Stat label="Koreksi dalam SLA (30h)" value={o?.review_sla_pct != null ? `${o.review_sla_pct}%` : "–"} hint="Target ≥90%" />}
        {recitationOn && <Stat label="Lewat SLA saat ini" value={o?.overdue_reviews ?? 0} />}
        <Stat label="Fill rate kelas" value={o?.fill_rate != null ? `${o.fill_rate}%` : "–"} />
        <Stat label="Kelulusan menunggu" value={exams?.length ?? 0} />
      </div>
      <DashboardGrid
        main={<>
          <div id="ujian" className="scroll-mt-20">
          <Card>
            <h2 className="mb-3 font-semibold">Persetujuan kelulusan</h2>
            {!exams?.length ? <Empty>Tidak ada kelulusan yang menunggu persetujuan.</Empty> : exams.map((e) => (
              <div key={e.id} className="mb-3 rounded-xl border border-line p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span><b>{(e.profiles as unknown as { full_name: string }).full_name}</b> · {(e.classes as unknown as { title: string }).title} · percobaan {e.attempt}</span>
                  {e.submission_id && <Link href={`/pengajar/koreksi/${e.submission_id}`} className="text-brand underline">Dengar & lihat skor</Link>}
                </div>
                {!!outcomes.get(e.id)?.length && <details className="mt-2"><summary className="cursor-pointer text-sm font-semibold text-brand">Hasil uji capaian</summary><div className="mt-2"><OutcomeList items={outcomes.get(e.id)!} /></div></details>}
                {e.scored_by === v.userId ? <p className="mt-2 text-xs text-muted">Anda penilai ujian ini. Persetujuan dilakukan oleh musyrif lain.</p> : (
                  <ActionForm action={decideExam} className="mt-2 space-y-2">
                    <input type="hidden" name="exam_id" value={e.id} />
                    <textarea name="remedial_plan" rows={2} placeholder="Rencana perbaikan (bila belum lulus)" className={`${inputClass} py-2`} />
                    <Field label="Jadwal ujian ulang (bila belum lulus)"><input name="retake_at" type="datetime-local" className={inputClass} /></Field>
                    <div className="flex gap-2">
                      <button name="approve" value="1" className={buttonClass("primary")}>Setujui (cek aturan kelulusan)</button>
                      <button name="approve" value="0" className={buttonClass("secondary")}>Belum lulus</button>
                    </div>
                  </ActionForm>
                )}
              </div>
            ))}
            <p className="text-xs text-muted">Lulus bila: kehadiran ≥75%, semua capaian kelas lulus{recitationOn && ", setoran wajib ≥80%"}, dan disetujui musyrif.</p>
          </Card>
          </div>
          {recitationOn && <><Card>
            <h2 className="mb-3 font-semibold">SLA per pengajar</h2>
            <Table head={["Pengajar", "Dikoreksi 30h", "Dalam SLA", "Terlambat", "Kepuasan"]}>
              {o?.teacher_sla.map((t) => (
                <tr key={t.user_id}><td className={td}>{t.teacher}</td><td className={td}>{t.reviewed_30d}</td><td className={td}>{t.sla_pct ?? "–"}%</td>
                  <td className={td}>{t.overdue > 0 ? <Badge tone="danger">{t.overdue}</Badge> : 0}</td><td className={td}>{t.satisfaction ?? "–"}</td></tr>
              ))}
            </Table>
          </Card>
          <div id="qa" className="scroll-mt-20">
          <Card>
            <h2 className="mb-3 font-semibold">Sampel acak koreksi (QA)</h2>
            {picks.map((r) => (
              <ActionForm key={r.id} action={qaReview} className="mb-3 space-y-2 rounded-xl border border-line p-3">
                <p className="text-sm"><Link href={`/belajar/setoran/${r.submission_id}`} className="text-brand underline">Setoran</Link> · {(r.recitation_submissions as unknown as { classes: { title: string } }).classes.title} · {r.outcome}: “{r.summary}”</p>
                <input type="hidden" name="teacher_id" value={r.reviewer_id} /><input type="hidden" name="submission_id" value={r.submission_id} />
                <div className="flex flex-wrap gap-2">
                  <select name="verdict" className={`${inputClass} max-w-xs`}><option value="sesuai">Sesuai</option><option value="perlu_perbaikan">Perlu perbaikan</option><option value="tidak_sesuai">Tidak sesuai</option></select>
                  <input name="feedback" placeholder="Umpan balik ke pengajar" className={inputClass} />
                  <SubmitButton variant="secondary">Simpan</SubmitButton>
                </div>
              </ActionForm>
            ))}
            {!picks.length && <Empty>Belum ada koreksi untuk disampel.</Empty>}
          </Card>
          </div></>}
        </>}
        rail={<>
          {recitationOn && <RailCard title="Eskalasi: setoran lewat SLA">
            {!overdue?.length ? <Empty>Tidak ada.</Empty> : <ul className="divide-y divide-line text-sm">{overdue.map((s) => (
              <li key={s.id} className="flex justify-between py-2"><Link href={`/pengajar/koreksi/${s.id}`} className="text-brand underline">{(s.profiles as unknown as { full_name: string }).full_name} · {(s.classes as unknown as { title: string }).title}</Link><span className="text-danger">{fmtDateTime(s.due_review_at!, tz)}</span></li>
            ))}</ul>}
          </RailCard>}
          <div id="materi" className="scroll-mt-20">
          <RailCard title="Review materi">
            {!lessons?.length ? <Empty>Tidak ada materi menunggu review.</Empty> : lessons.map((l) => (
              <ActionForm key={l.id} action={reviewLesson} className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                <input type="hidden" name="lesson_id" value={l.id} />
                <span className="flex-1">{l.title} <span className="text-muted">· {(l.modules as unknown as { title: string }).title}</span> {l.musyrif_reviewed_by && <Badge tone="ok">Musyrif ✓</Badge>}</span>
                {!l.musyrif_reviewed_by && <button name="action" value="musyrif_ok" className={buttonClass("primary", "min-h-9 px-3.5 text-sm")}>Setujui (musyrif)</button>}
                <button name="action" value="reject" className={buttonClass("secondary", "min-h-9 px-3.5 text-sm")}>Kembalikan</button>
              </ActionForm>
            ))}
          </RailCard>
          </div>
        </>}
      />
    </div>
  );
}
