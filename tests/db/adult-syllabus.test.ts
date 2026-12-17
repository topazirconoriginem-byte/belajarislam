/** docs/SILABUS_Dewasa.md — tingkat dewasa, uji capaian, kelulusan tanpa rekaman, rencana sesi privat. */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "./harness";

let db: Db;
const ids: Record<string, string> = {};
const ym = (y: number) => `${new Date().getFullYear() - y}-01`;
const one = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows[0];
const expectErr = (p: Promise<unknown>, code: string) => expect(p).rejects.toThrow(new RegExp(code));
const seed = readFileSync("supabase/seed.sql", "utf8");
const level = async (slug: string, n: number) =>
  (await one<{ id: string }>(`select l.id from levels l join programs p on p.id=l.program_id where p.slug=$1 and l.number=$2`, [slug, n])).id;
const newClass = async (lvl: string, format = "group") => {
  const c = await one<{ id: string }>(`insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota, status)
    values ('Uji', $1, $2::class_format, 'adult', 'akhwat', $3, $4, 1, 'running') returning id`, [lvl, format, ids.teacher, format === "private" ? 1 : 8]);
  await db.query(`insert into class_members (class_id, user_id, status) values ($1, $2, 'active')`, [c.id, ids.adult]);
  return c.id;
};
const record = (uid: string, cls: string, key: string, correct: number | null, ok: boolean | null) =>
  db.as(uid, (tx) => tx.query<{ p: boolean }>(`select rpc_record_outcome_check($1, $2, $3, $4, $5) p`, [cls, ids.adult, key, correct, ok])).then((r) => r.rows[0].p);
const submit = (uid: string, cls: string) => db.as(uid, (tx) => tx.query<{ id: string }>(`select rpc_submit_level_completion($1, $2) id`, [cls, ids.adult])).then((r) => r.rows[0].id);

beforeAll(async () => {
  db = await createDb();
  await db.exec(seed);
  for (const [k, name] of [["teacher", "Ustadzah"], ["adult", "Peserta"], ["other", "Lain"], ["musyrif", "Musyrifah"]]) {
    ids[k] = await db.signUp(`${k}@d.id`, { full_name: name, birth_ym: ym(30), learning_group: "akhwat" });
  }
  await db.exec(`
    insert into user_roles (user_id, role) values ('${ids.teacher}', 'teacher'), ('${ids.musyrif}', 'musyrif'), ('${ids.musyrif}', 'admin');
    insert into teacher_profiles (user_id, display_name, status) values ('${ids.teacher}', 'Ustadzah', 'active');
  `);
});

describe("Tingkat dewasa", () => {
  it("12 kelas terbit dengan jumlah sesi sesuai silabus, rencana lengkap, dan rubrik", async () => {
    const r = await db.query(`select p.slug, l.number n, l.session_count s, (select count(*)::int from level_session_plans x where x.level_id=l.id) plans,
        jsonb_array_length(l.outcomes) outcomes, (select count(*) > 0 from level_competencies c where c.level_id=l.id) rubric
      from levels l join programs p on p.id=l.program_id where l.segment='adult' and l.status='published' order by p.slug desc, l.number`);
    const row = (slug: string, n: number, s: number, outcomes: number) => ({ slug, n, s, plans: s, outcomes, rubric: true });
    expect(r.rows).toEqual([
      ...[4, 4, 4, 4, 6, 8].map((s, i) => row("tahsin", 21 + i, s, 1)),
      ...[6, 6, 6, 6, 4, 4].map((s, i) => row("pai", 21 + i, s, i < 3 ? 1 : 2)),
    ]);
  });

  it("setiap sesi selain uji capaian punya topik; setiap topik aktif untuk dewasa yang diajarkan tersedia", async () => {
    const r = await db.query(`select l.number, x.seq from level_session_plans x join levels l on l.id=x.level_id
      where l.outcomes <> '[]' and x.title <> 'Uji capaian' and not exists (select 1 from level_session_plan_topics t join syllabus_topics s on s.id=t.topic_id and s.active where t.plan_id=x.id)`);
    expect(r.rows).toEqual([]);
  });

  it("seed ulang tidak menimpa suntingan admin dan tidak mengarsipkan lagi", async () => {
    const lvl = await level("tahsin", 21);
    await db.query(`update level_session_plans set title='Disunting' where level_id=$1 and seq=1`, [lvl]);
    await db.query(`delete from level_session_plan_topics where plan_id=(select id from level_session_plans where level_id=$1 and seq=1)`, [lvl]);
    await db.query(`update levels set status='published' where id=$1`, [await level("tahsin", 11)]);
    await db.exec(seed);
    const p = await one<{ title: string; n: number }>(`select title, (select count(*)::int from level_session_plan_topics t where t.plan_id=x.id) n from level_session_plans x where level_id=$1 and seq=1`, [lvl]);
    expect(p).toEqual({ title: "Disunting", n: 0 });
    expect((await one<{ status: string }>(`select status from levels where id=$1`, [await level("tahsin", 11)])).status).toBe("published");
  });

  it("kurikulum lama yang sudah dipakai kelas tidak diarsipkan", async () => {
    const d = await createDb();
    const cut = seed.indexOf("-- Silabus dewasa (docs/SILABUS_Dewasa.md)");
    await d.exec(seed.slice(0, cut)); // keadaan sebelum silabus dewasa
    const t = await d.signUp("t@x.id", { full_name: "T", birth_ym: ym(30), learning_group: "akhwat" });
    await d.query(`insert into teacher_profiles (user_id, display_name, status) values ($1, 'T', 'active')`, [t]);
    await d.query(`insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota)
      select 'Lama', l.id, 'group', 'adult', 'akhwat', $1, 8, 1 from levels l where l.number=11 and l.title='Tahsin Dewasa'`, [t]);
    await d.exec(seed);
    const r = await d.query<{ title: string; status: string }>(`select title, status::text from levels where number=11 order by title`);
    expect(r.rows).toEqual([{ title: "PAI Dewasa 1 · Akidah", status: "archived" }, { title: "Tahsin Dewasa", status: "published" }]);
  });

  it("level tiga tingkat versi 15 Des diarsipkan bila belum dipakai kelas, dibiarkan bila sudah", async () => {
    const d = await createDb();
    const cut = seed.indexOf("-- Silabus dewasa (docs/SILABUS_Dewasa.md)");
    await d.exec(seed.slice(0, cut));
    await d.exec(`insert into levels (program_id, number, title, track, segment, status)
      select id, case slug when 'tahsin' then 12 else 16 end, case slug when 'tahsin' then 'Tahsin Dewasa · Pemula' else 'Agama Islam Dewasa · Pemula' end, 'standard', 'adult', 'published'
        from programs where slug in ('tahsin', 'pai')`);
    const t = await d.signUp("t2@x.id", { full_name: "T", birth_ym: ym(30), learning_group: "akhwat" });
    await d.query(`insert into teacher_profiles (user_id, display_name, status) values ($1, 'T', 'active')`, [t]);
    await d.query(`insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota)
      select 'Dipakai', l.id, 'group', 'adult', 'akhwat', $1, 8, 4 from levels l where l.title='Agama Islam Dewasa · Pemula'`, [t]);
    await d.exec(seed);
    const r = await d.query<{ title: string; status: string }>(`select title, status::text from levels where title like '%Dewasa · Pemula' order by title`);
    expect(r.rows).toEqual([{ title: "Agama Islam Dewasa · Pemula", status: "published" }, { title: "Tahsin Dewasa · Pemula", status: "archived" }]);
  });

  it("capaian tidak valid ditolak", async () => {
    const lvl = await level("tahsin", 23);
    const base = { key: "a", title: "A", outcome: "B", method: "count", total: 10, min: 8, practice: false };
    for (const bad of [[{ ...base, min: 11 }], [base, base], [{ ...base, method: "x" }], [{ ...base, title: "" }], {}]) {
      await expectErr(db.query(`update levels set outcomes=$2 where id=$1`, [lvl, JSON.stringify(bad)]), "levels_outcomes");
    }
  });
});

describe("Uji capaian & kelulusan", () => {
  it("ambang 8 dari 10, praktik wajib tepat, hasil terbaru berlaku, dan akses dibatasi", async () => {
    const c = (ids.pai = await newClass(await level("pai", 21)));
    await expectErr(record(ids.adult, c, "akidah_thaharah", 10, null), "NHW_FORBIDDEN");
    await expectErr(record(ids.teacher, c, "akidah_thaharah", 11, null), "NHW_BAD_INPUT");
    await expectErr(record(ids.teacher, c, "tidak_ada", 8, null), "NHW_NOT_FOUND");
    await expectErr(record(ids.teacher, c, "akidah_thaharah", 10, null), "NHW_BAD_INPUT");
    expect(await record(ids.teacher, c, "akidah_thaharah", 7, true)).toBe(false);
    expect(await record(ids.teacher, c, "akidah_thaharah", 8, true)).toBe(true);
    expect(await record(ids.teacher, c, "akidah_thaharah", 10, false)).toBe(false);
    await expectErr(submit(ids.teacher, c), "NHW_INCOMPLETE");
    const st = await db.as(ids.adult, (tx) => tx.query(`select key, correct, passed, attempts from rpc_outcome_status($1, $2)`, [c, ids.adult]));
    expect(st.rows).toEqual([{ key: "akidah_thaharah", correct: 10, passed: false, attempts: 3 }]);
    await expectErr(db.as(ids.other, (tx) => tx.query(`select * from rpc_outcome_status($1, $2)`, [c, ids.adult])), "NHW_FORBIDDEN");
    expect((await db.as(ids.other, (tx) => tx.query(`select * from level_outcome_checks`))).rows).toHaveLength(0);
    await expectErr(db.as(ids.teacher, (tx) => tx.query(`update level_outcome_checks set passed = true`)), "permission denied");
  });

  it("semua lulus → diajukan → disetujui musyrif → sertifikat memakai judul tingkat", async () => {
    const c = ids.pai;
    expect(await record(ids.teacher, c, "akidah_thaharah", 9, true)).toBe(true);
    await expectErr(submit(ids.other, c), "NHW_FORBIDDEN");
    const exam = await submit(ids.teacher, c);
    await expectErr(submit(ids.teacher, c), "NHW_STATE");
    await expectErr(record(ids.teacher, c, "akidah_thaharah", 2, false), "NHW_LOCKED");
    await expectErr(db.as(ids.teacher, (tx) => tx.query(`select rpc_decide_level_exam($1, true)`, [exam])), "NHW_FORBIDDEN");
    const r = await db.as(ids.musyrif, (tx) => tx.query<{ r: { passed: boolean; certificate: string } }>(`select rpc_decide_level_exam($1, true) r`, [exam]));
    expect(r.rows[0].r.passed).toBe(true);
    expect((await one<{ t: string }>(`select level_title t from certificates where number=$1`, [r.rows[0].r.certificate])).t).toBe("Agama Islam Dewasa · Pemula 1");
  });

  it("target hafalan dicatat tanpa jumlah benar; setelah ditolak bisa diuji dan diajukan lagi", async () => {
    const c = await newClass(await level("pai", 26));
    await expectErr(record(ids.teacher, c, "hafalan", null, null), "NHW_BAD_INPUT");
    await record(ids.teacher, c, "ulumul_quran", 10, null);
    expect(await record(ids.teacher, c, "hafalan", null, true)).toBe(true);
    const exam = await submit(ids.teacher, c);
    await db.as(ids.musyrif, (tx) => tx.query(`select rpc_decide_level_exam($1, false)`, [exam]));
    expect(await record(ids.teacher, c, "hafalan", null, true)).toBe(true);
    await submit(ids.teacher, c);
    expect((await one<{ a: number }>(`select max(attempt) a from level_exams where class_id=$1`, [c])).a).toBe(2);
  });
});

describe("Kelas privat", () => {
  it("menyalin rencana sesi level; sesi pengganti mengambil nomor sesi yang batal", async () => {
    const c = await newClass(await level("tahsin", 26), "private");
    expect((await one<{ n: number }>(`select count(*)::int n from class_session_plans where class_id=$1`, [c])).n).toBe(8);
    const add = async (d: number) => one<{ id: string; seq: number }>(`insert into sessions (class_id, teacher_id, start_at, end_at)
      values ($1, $2, now() + make_interval(days => $3), now() + make_interval(days => $3, hours => 1)) returning id, seq`, [c, ids.teacher, d]);
    const s = [await add(1), await add(2), await add(3)];
    expect(s.map((x) => x.seq)).toEqual([1, 2, 3]);
    await db.query(`update sessions set status='cancelled' where id=$1`, [s[1].id]);
    expect((await add(4)).seq).toBe(2);
    expect((await add(5)).seq).toBe(4);
  });
});
