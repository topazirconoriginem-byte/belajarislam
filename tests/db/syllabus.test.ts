/**
 * docs/PLAN_Silabus_Mengajar.md — taksonomi silabus, kompetensi multi-domain, pelacak hafalan,
 * setoran per program, PAI berjenjang, laporan mingguan.
 */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "./harness";

let db: Db;
const ids: Record<string, string> = {};
const ym = (y: number) => `${new Date().getFullYear() - y}-01`;
const one = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows[0];
const expectErr = (p: Promise<unknown>, code: string) => expect(p).rejects.toThrow(new RegExp(code));
const topic = async (code: string) => (await one<{ id: string }>(`select id from syllabus_topics where code=$1`, [code])).id;
const item = async (code: string) => (await one<{ id: string }>(`select id from memorization_items where code=$1`, [code])).id;
const comp = async (code: string) => (await one<{ id: string }>(`select id from competencies where code=$1`, [code])).id;

beforeAll(async () => {
  db = await createDb();
  await db.exec(readFileSync("supabase/seed.sql", "utf8"));
  ids.admin = await db.signUp("admin@s.id", { full_name: "Admin", birth_ym: ym(30), learning_group: "ikhwan" });
  ids.teacher = await db.signUp("ustadzah@s.id", { full_name: "Ustadzah", birth_ym: ym(28), learning_group: "akhwat" });
  ids.parent = await db.signUp("ibu@s.id", { full_name: "Ibu Wali", birth_ym: ym(35), learning_group: "akhwat" });
  ids.adult = await db.signUp("dewasa@s.id", { full_name: "Peserta Dewasa", birth_ym: ym(30), learning_group: "akhwat" });
  ids.other = await db.signUp("lain@s.id", { full_name: "Orang Lain", birth_ym: ym(30), learning_group: "akhwat" });
  await db.exec(`
    insert into user_roles (user_id, role) values ('${ids.admin}', 'admin'), ('${ids.teacher}', 'teacher');
    insert into teacher_profiles (user_id, display_name, status, can_teach_minors, safeguarding_trained_at)
    values ('${ids.teacher}', 'Ustadzah', 'active', true, now());
  `);
  const r = await db.as(ids.parent, (tx) => tx.query<{ request_id: string; token: string }>(`select * from rpc_guardian_add_child('Aisyah Kecil', $1, 'akhwat')`, [ym(5)]));
  ids.kid = await db.signUp(`anak-${r.rows[0].request_id}@anak.invalid`, { flow: "child", child_request_id: r.rows[0].request_id, token: r.rows[0].token });
  ids.paiKid1 = (await one<{ id: string }>(`select l.id from levels l join programs p on p.id=l.program_id where p.slug='pai' and l.number=1`)).id;
  ids.paiAdult1 = (await one<{ id: string }>(`select l.id from levels l join programs p on p.id=l.program_id where p.slug='pai' and l.number=11`)).id;
});

describe("Taksonomi silabus", () => {
  it("pohon tersemai dengan induk yang konsisten; perbaikan label diterapkan", async () => {
    const n = await one<{ pillars: number; topics: number; orphans: number }>(`
      select count(*) filter (where node_type='pillar')::int pillars, count(*) filter (where node_type='topic')::int topics,
             count(*) filter (where node_type<>'pillar' and parent_id is null)::int orphans from syllabus_topics`);
    expect(n).toMatchObject({ pillars: 2, orphans: 0 });
    expect(n.topics).toBeGreaterThan(50);
    expect((await one<{ title: string }>(`select title from syllabus_topics where code='pai.tematik'`)).title).toBe("Qur'an & hadits tematik");
    expect((await one<{ p: string }>(`select p.code p from syllabus_topics t join syllabus_topics p on p.id=t.parent_id where t.code='pai.sejarah.ulul_azmi'`)).p).toBe("pai.sejarah");
  });

  it("publik membaca topik aktif; hanya tim kurikulum yang menulis; topik terpakai tidak bisa dihapus", async () => {
    const akidah = await topic("pai.akidah");
    const pub = await db.as(null, (tx) => tx.query<{ n: number }>(`select count(*)::int n from syllabus_topics`));
    expect(pub.rows[0].n).toBeGreaterThan(50);
    await expectErr(db.as(ids.adult, (tx) => tx.query(`insert into syllabus_topics (parent_id, code, title, node_type) values ($1, 'pai.akidah.x', 'X', 'topic')`,
      [akidah])), "row-level security");
    await db.as(ids.admin, (tx) => tx.query(`insert into syllabus_topics (parent_id, code, title, node_type) values ($1, 'pai.akidah.uji', 'Topik uji', 'topic')`,
      [akidah]));
    const uji = await topic("pai.akidah.uji");
    await expectErr(db.as(ids.admin, (tx) => tx.query(`insert into syllabus_topics (parent_id, code, title, node_type) values ($1, 'pai.akidah.uji.x', 'Anak topik', 'topic')`,
      [uji])), "NHW_BAD_INPUT");
    await db.as(ids.admin, (tx) => tx.query(`delete from syllabus_topics where code='pai.akidah.uji'`));
    await expectErr(db.as(ids.admin, (tx) => tx.query(`delete from syllabus_topics where code='pai.akidah.rukun_islam'`)), "NHW_IN_USE");
  });

  it("cakupan: topik PAI punya rencana sesi, kuis, & item hafalan; non-staf ditolak", async () => {
    const rows = await db.as(ids.admin, (tx) => tx.query<{ code: string; plans: number; quizzes: number; memorization: number; lessons_published: number }>(
      `select code, plans, quizzes, memorization, lessons_published from rpc_syllabus_coverage(null, null)`));
    const by = Object.fromEntries(rows.rows.map((r) => [r.code, r]));
    expect(by["pai.akidah.rukun_islam"].plans).toBeGreaterThan(0);
    expect(by["pai.akidah.rukun_islam"].quizzes).toBeGreaterThan(0);
    expect(by["pai.akidah.rukun_islam"].lessons_published).toBe(0); // bank soal masih draf
    expect(by["pai.hafalan.tahfidz.juz_30"].memorization).toBe(37);
    expect(by["pai.hafalan.doa.makan"].memorization).toBe(2);
    const child = await db.as(ids.admin, (tx) => tx.query<{ code: string }>(`select code from rpc_syllabus_coverage(null, 'child')`));
    expect(child.rows.map((r) => r.code)).not.toContain("pai.fiqh.muamalah.sewa");
    await expectErr(db.as(ids.adult, (tx) => tx.query(`select * from rpc_syllabus_coverage()`)), "NHW_FORBIDDEN");
  });

  it("kelas baru menyalin topik rencana sesi level; progres topik per kelas", async () => {
    const c = await one<{ id: string }>(`insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota, status, schedule, starts_on)
      values ('PAI Anak Uji', $1, 'group', 'child', null, $2, 8, 1, 'open', '[{"weekday":6,"time":"08:00","minutes":45}]', current_date - 20) returning id`,
      [ids.paiKid1, ids.teacher]);
    ids.kidClass = c.id;
    const t = await one<{ n: number }>(`select count(*)::int n from class_session_plan_topics pt join class_session_plans p on p.id=pt.plan_id where p.class_id=$1`, [c.id]);
    expect(t.n).toBeGreaterThan(5);
    await db.query(`insert into class_members (class_id, user_id, status) values ($1, $2, 'active')`, [c.id, ids.kid]);
    ids.kidSession = (await one<{ id: string }>(`insert into sessions (class_id, teacher_id, start_at, end_at, seq, status, completed_at)
      values ($1, $2, now() - interval '2 days', now() - interval '2 days' + interval '45 minutes', 3, 'completed', now() - interval '2 days') returning id`,
      [c.id, ids.teacher])).id;
    await db.query(`insert into attendance (session_id, user_id, status, score, marked_by) values ($1, $2, 'present', 4, $3)`, [ids.kidSession, ids.kid, ids.teacher]);
    const pr = await db.as(ids.admin, (tx) => tx.query<{ topics_done: number; done_titles: string[] }>(`select * from rpc_class_syllabus_progress($1)`, [c.id]));
    expect(pr.rows[0].topics_done).toBe(1);
    expect(pr.rows[0].done_titles).toEqual(["Rukun Islam"]);
    await expectErr(db.as(ids.other, (tx) => tx.query(`select * from rpc_class_syllabus_progress($1)`, [c.id])), "NHW_FORBIDDEN");
  });
});

describe("Kompetensi multi-domain", () => {
  it("adab tidak boleh jadi syarat kelulusan kelas anak", async () => {
    await expectErr(db.query(`update level_competencies set required = true where level_id=$1 and competency_id=$2`, [ids.paiKid1, await comp("pai_adab")]), "NHW_ADAB_NOT_REQUIRED");
  });

  it("skor induk tajwid = skor terendah bab yang dinilai (penilaian live)", async () => {
    const lvl = (await one<{ id: string }>(`select l.id from levels l join programs p on p.id=l.program_id where p.slug='tahsin' and l.number=11`)).id;
    const c = await one<{ id: string }>(`insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota, status)
      values ('Tahsin Dewasa Uji', $1, 'group', 'adult', 'akhwat', $2, 8, 1, 'running') returning id`, [lvl, ids.teacher]);
    await db.query(`insert into class_members (class_id, user_id, status) values ($1, $2, 'active')`, [c.id, ids.adult]);
    const s = await one<{ id: string }>(`insert into sessions (class_id, teacher_id, start_at, end_at) values ($1, $2, now() - interval '10 minutes', now() + interval '50 minutes') returning id`, [c.id, ids.teacher]);
    const scores = JSON.stringify({ [await comp("tj_nun_sukun")]: 4, [await comp("tj_qalqalah")]: 2, [await comp("mad")]: 3 });
    await expectErr(db.as(ids.other, (tx) => tx.query(`select rpc_score_live($1, $2, $3)`, [s.id, ids.adult, scores])), "NHW_FORBIDDEN");
    const adab = JSON.stringify({ [await comp("pai_adab")]: 3 });
    await expectErr(db.as(ids.teacher, (tx) => tx.query(`select rpc_score_live($1, $2, $3)`, [s.id, ids.adult, adab])), "NHW_BAD_INPUT");
    await db.as(ids.teacher, (tx) => tx.query(`select rpc_score_live($1, $2, $3)`, [s.id, ids.adult, scores]));
    const p = await db.as(ids.adult, (tx) => tx.query<{ p: { mastery: { source: string; competencies: { code: string; score: number | null; parts: { code: string }[] }[] } } }>(
      `select fn_class_progress($1, $2) p`, [c.id, ids.adult]));
    const tajwid = p.rows[0].p.mastery.competencies.find((x) => x.code === "tajwid")!;
    expect(tajwid.score).toBe(2);
    expect(tajwid.parts.map((x) => x.code).sort()).toEqual(["tj_nun_sukun", "tj_qalqalah"]);
    expect(p.rows[0].p.mastery.competencies.find((x) => x.code === "mad")!.score).toBe(3);
    expect(p.rows[0].p.mastery.source).toBe("rubric");
  });

  it("kuis mengisi kompetensi pemahaman otomatis", async () => {
    const q = await one<{ id: string }>(`select q.id from quizzes q where q.level_id=$1`, [ids.paiAdult1]);
    const c = await one<{ id: string }>(`insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota, status)
      values ('PAI Dewasa Uji', $1, 'group', 'adult', 'akhwat', $2, 8, 1, 'running') returning id`, [ids.paiAdult1, ids.teacher]);
    await db.query(`insert into class_members (class_id, user_id, status) values ($1, $2, 'active')`, [c.id, ids.adult]);
    const answers = await one<{ a: Record<string, string> }>(`select jsonb_object_agg(id::text, answer) a from quiz_questions where quiz_id=$1`, [q.id]);
    await db.as(ids.adult, (tx) => tx.query(`select * from rpc_submit_quiz($1, $2)`, [q.id, JSON.stringify(answers.a)]));
    const p = await db.as(ids.adult, (tx) => tx.query<{ p: { mastery: { pct: number; competencies: { code: string; score: number }[] } } }>(`select fn_class_progress($1, $2) p`, [c.id, ids.adult]));
    expect(p.rows[0].p.mastery.competencies.find((x) => x.code === "pai_pemahaman")!.score).toBe(4);
    expect(p.rows[0].p.mastery.pct).toBe(100);
  });

  it("remaja boleh memakai kurikulum standar dewasa (kebijakan)", async () => {
    await db.query(`insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota)
      values ('PAI Remaja', $1, 'group', 'minor', 'akhwat', $2, 8, 1)`, [ids.paiAdult1, ids.teacher]);
    await expectErr(db.query(`insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota)
      values ('PAI Anak salah', $1, 'group', 'child', null, $2, 8, 1)`, [ids.paiAdult1, ids.teacher]), "NHW_SEGMENT_MISMATCH");
  });
});

describe("Pelacak hafalan", () => {
  it("item tersemai: 37 surat juz 30, surat pilihan, doa bersumber", async () => {
    const r = await one<{ juz30: number; pilihan: number; doa: number; nosrc: number }>(`
      select count(*) filter (where collection='juz30')::int juz30, count(*) filter (where collection='pilihan')::int pilihan,
             count(*) filter (where collection='doa')::int doa, count(*) filter (where kind='dua' and source_note is null)::int nosrc from memorization_items`);
    expect(r).toMatchObject({ juz30: 37, pilihan: 6, nosrc: 0 });
    expect(r.doa).toBeGreaterThanOrEqual(12);
  });

  it("orang tua menandai 'proses' untuk anak; lancar hanya oleh pengajar; orang lain tak bisa membaca", async () => {
    const doa = await item("dua.makan");
    await db.as(ids.parent, (tx) => tx.query(`select rpc_set_memorization_status($1, $2, 'proses')`, [ids.kid, doa]));
    await expectErr(db.as(ids.parent, (tx) => tx.query(`select rpc_set_memorization_status($1, $2, 'lancar')`, [ids.kid, doa])), "NHW_NEEDS_TEACHER");
    await expectErr(db.as(ids.other, (tx) => tx.query(`select rpc_set_memorization_status($1, $2, 'proses')`, [ids.kid, doa])), "NHW_FORBIDDEN");
    await db.as(ids.teacher, (tx) => tx.query(`select rpc_set_memorization_status($1, $2, 'lancar', 'Lancar, makhraj baik')`, [ids.kid, doa]));
    await expectErr(db.as(ids.parent, (tx) => tx.query(`select rpc_set_memorization_status($1, $2, 'belum')`, [ids.kid, doa])), "NHW_NEEDS_TEACHER");
    const seen = await db.as(ids.parent, (tx) => tx.query<{ status: string; verified_by: string }>(`select status, verified_by from memorization_progress where user_id=$1`, [ids.kid]));
    expect(seen.rows).toEqual([{ status: "lancar", verified_by: ids.teacher }]);
    const hidden = await db.as(ids.other, (tx) => tx.query(`select * from memorization_progress where user_id=$1`, [ids.kid]));
    expect(hidden.rows).toHaveLength(0);
    const tidur = await item("dua.tidur");
    await expectErr(db.as(ids.parent, (tx) => tx.query(`insert into memorization_progress (user_id, item_id, status) values ($1, $2, 'proses')`, [ids.kid, tidur])), "permission denied");
  });

  it("setoran tertaut item yang Diterima menaikkan status ke lancar; setoran per program", async () => {
    await db.query(`update policy_settings set value='false' where key='feature.recitation'`);
    const lvl = (await one<{ id: string }>(`select l.id from levels l join programs p on p.id=l.program_id where p.slug='tahsin' and l.number=11`)).id;
    const c = await one<{ id: string }>(`select id from classes where level_id=$1 and title='Tahsin Dewasa Uji'`, [lvl]);
    await expectErr(db.as(ids.adult, (tx) => tx.query(`select * from rpc_create_submission($1)`, [c.id])), "NHW_FEATURE_OFF");
    await db.query(`update programs set recitation_enabled = true where slug='tahsin'`);
    expect((await db.as(ids.adult, (tx) => tx.query<{ ok: boolean }>(`select recitation_available_for() ok`))).rows[0].ok).toBe(true);
    const sub = await db.as(ids.adult, (tx) => tx.query<{ id: string }>(`select id from rpc_create_submission($1)`, [c.id]));
    const sid = sub.rows[0].id;
    const ikhlas = await item("surah.112");
    await db.as(ids.adult, (tx) => tx.query(`select rpc_link_submission_item($1, $2)`, [sid, ikhlas]));
    await db.query(`insert into storage.objects (bucket_id, name) values ('recitations', $1)`, [`${ids.adult}/${sid}.webm`]);
    await db.as(ids.adult, (tx) => tx.query(`select rpc_submit_recitation($1, $2, 'audio/webm', 30)`, [sid, `${ids.adult}/${sid}.webm`]));
    await db.as(ids.teacher, (tx) => tx.query(`select rpc_review_submission($1, 'accepted', 'Bagus', '{}'::jsonb)`, [sid]));
    const m = await one<{ status: string; last_submission_id: string }>(`select status, last_submission_id from memorization_progress where user_id=$1 and item_id=$2`, [ids.adult, ikhlas]);
    expect(m).toEqual({ status: "lancar", last_submission_id: sid });
    await db.query(`update programs set recitation_enabled = null where slug='tahsin'`);
  });
});

describe("Laporan mingguan", () => {
  it("orang tua melihat sesi, topik yang dibahas, dan kenaikan hafalan; ringkasan masuk outbox", async () => {
    const r = await db.as(ids.parent, (tx) => tx.query<{ r: { sessions: { topics: string[]; score: number }[]; memorization: { to: string }[]; memorization_totals: Record<string, { total: number; lancar: number }> } }>(
      `select rpc_learner_weekly_report($1) r`, [ids.kid]));
    const rep = r.rows[0].r;
    expect(rep.sessions[0]).toMatchObject({ topics: ["Rukun Islam"], score: 4 });
    expect(rep.memorization.map((x) => x.to)).toEqual(["proses", "lancar"]);
    expect(rep.memorization_totals.doa.lancar).toBe(1);
    expect(rep.memorization_totals.pilihan.total).toBe(2); // anak: hanya surat pilihan tanpa batas segmen
    await expectErr(db.as(ids.other, (tx) => tx.query(`select rpc_learner_weekly_report($1)`, [ids.kid])), "NHW_FORBIDDEN");
    await expectErr(db.as(ids.parent, (tx) => tx.query(`select svc_enqueue_guardian_weekly(true)`)), "permission denied");
    const n = await one<{ n: number }>(`select svc_enqueue_guardian_weekly(true) n`);
    expect(n.n).toBe(1);
    const note = await one<{ user_id: string; payload: { topics: string[]; memorization_up: number } }>(`select user_id, payload from notifications where template='guardian_weekly'`);
    expect(note.user_id).toBe(ids.parent);
    expect(note.payload).toMatchObject({ topics: ["Rukun Islam"], memorization_up: 2 });
    await db.query(`select svc_enqueue_guardian_weekly(true)`);
    expect((await one<{ n: number }>(`select count(*)::int n from notifications where template='guardian_weekly'`)).n).toBe(1);
  });
});
