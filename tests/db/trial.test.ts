/** Migrasi 0034–0036: silabus publik & trial kelas 1-on-1 (pesan → bayar → sesi → saran kelas). */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "./harness";

let db: Db;
const ids: Record<string, string> = {};
const ym = `${new Date().getFullYear() - 30}-01`;
const ROOM = "https://zoom.us/j/111";
const one = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows[0];
const fails = (p: Promise<unknown>, code: string) => expect(p).rejects.toThrow(new RegExp(code));
const all = <T>(uid: string | null, sql: string, p: unknown[] = []) => db.as(uid, (tx) => tx.query<T>(sql, p)).then((r) => r.rows);
const call = async <T>(uid: string | null, sql: string, p: unknown[] = []) => (await all<T>(uid, sql, p))[0];
type Slot = { slot_start: Date; teacher_id: string; teacher_name: string };
type Trial = { status: string; order_id: string; session_id: string; class_id: string; teacher_id: string };
const slots = (uid: string) => all<Slot>(uid, `select * from rpc_trial_slots(14)`);
const book = async (uid: string, start: Date, teacher: string | null = null) =>
  (await call<{ id: string }>(uid, `select rpc_book_trial($1, $2, $3, '{"kondisi":"nol"}') id`, [ids.program, start, teacher])).id;
const trial = (id: string) => one<Trial>(`select * from trials where id = $1`, [id]);
const confirm = (o: string) => call(ids.admin, `select rpc_confirm_manual_payment($1)`, [o]);
/** Geser sesi trial tanpa lewat RPC. */
const move = (sid: string, by: string) =>
  db.query(`update sessions set start_at = now() + $2::interval, end_at = now() + $2::interval + interval '30 minutes' where id = $1`, [sid, by]);

beforeAll(async () => {
  db = await createDb({ family: false });
  await db.exec(readFileSync("supabase/seed.sql", "utf8"));
  for (const k of ["teacher", "noroom", "ustadzah", "a", "b", "c", "d", "e", "admin"])
    ids[k] = await db.signUp(`${k}@t.id`, { full_name: k, birth_ym: ym, learning_group: k === "ustadzah" ? "akhwat" : "ikhwan" });
  await db.exec(`insert into user_roles (user_id, role) values ('${ids.admin}', 'admin')`);
  for (const t of ["teacher", "noroom", "ustadzah"]) {
    await db.exec(`insert into user_roles (user_id, role) values ('${ids[t]}', 'teacher');
      insert into teacher_profiles (user_id, display_name, status, max_sessions_per_day) values ('${ids[t]}', '${t}', 'active', 20);
      insert into teacher_availability (teacher_id, weekday, start_time, end_time) select '${ids[t]}', g, '08:00', '12:00' from generate_series(0, 6) g;`);
  }
  for (const t of ["teacher", "ustadzah"]) await call(ids[t], `select rpc_set_meeting_room($1)`, [ROOM]);
  ids.program = (await one<{ id: string }>(`select id from programs where slug = 'tahsin'`)).id;
  ids.level22 = (await one<{ id: string }>(`select id from levels where program_id = $1 and number = 22`, [ids.program])).id;
});

describe("Silabus publik", () => {
  it("pengunjung melihat 12 kelas & 62 pertemuan, tanpa bahan ajar dan tanpa akses tabel", async () => {
    await db.query(`update level_session_plans set body_md = 'RAHASIA'`);
    type P = { slug: string; levels: { session_count: number; outcomes: unknown[]; sessions: unknown[] }[] };
    const { s } = await call<{ s: P[] }>(null, `select rpc_public_syllabus() s`);
    expect(s.map((p) => [p.slug, p.levels.length])).toEqual([["tahsin", 6], ["pai", 6]]);
    const levels = s.flatMap((p) => p.levels);
    expect(levels.reduce((n, l) => n + l.sessions.length, 0)).toBe(62);
    expect(levels.every((l) => l.sessions.length === l.session_count && l.outcomes.length > 0)).toBe(true);
    expect(levels[0]).toMatchObject({ group_price: 200000, private: { minutes: 60 } });
    expect(await all(null, `select price_idr::int price, minutes, credit_days from rpc_trial_offer()`)).toEqual([{ price: 50000, minutes: 30, credit_days: 7 }]);
    expect(JSON.stringify(s)).not.toContain("RAHASIA");
    await fails(all(null, `select * from level_session_plans`), "permission denied");
  });
});

describe("Trial kelas", () => {
  it("jadwal hanya dari pengajar sesama jenis yang punya link Zoom, minimal 24 jam lagi", async () => {
    const s = await slots(ids.a);
    expect(s.length).toBeGreaterThan(50);
    expect(new Set(s.map((x) => x.teacher_name))).toEqual(new Set(["teacher"]));
    expect(Math.min(...s.map((x) => +x.slot_start))).toBeGreaterThan(Date.now() + 23.9 * 3600_000);
    await fails(all(null, `select * from rpc_trial_slots(14)`), "permission denied");
    await fails(all(ids.a, `select fn_activate_trial(gen_random_uuid())`), "permission denied");
  });

  it("pesan → lunas → masuk → hasil → honor", async () => {
    const start = (await slots(ids.a))[0].slot_start;
    const id = await book(ids.a, start);
    const t = await trial(id);
    expect(t.status).toBe("pending_payment");
    expect(await one(`select total_idr::int total, status::text from orders where id = $1`, [t.order_id])).toEqual({ total: 50000, status: "pending" });
    expect((await slots(ids.b)).some((x) => +x.slot_start === +start)).toBe(false);
    await fails(book(ids.b, start), "NHW_SLOT_UNAVAILABLE");
    await fails(book(ids.a, (await slots(ids.a))[3].slot_start), "NHW_ALREADY");
    expect(await all(ids.b, `select * from trials`)).toHaveLength(0);
    expect(await all(ids.a, `select * from teacher_meeting_rooms`)).toHaveLength(0);
    await fails(call(ids.a, `select rpc_get_join_url($1)`, [t.session_id]), "NHW_FORBIDDEN");
    expect(await all(ids.a, `select id from sessions`)).toHaveLength(1);
    expect(await all(ids.b, `select id from sessions`)).toHaveLength(0);

    await confirm(t.order_id);
    expect((await trial(id)).status).toBe("scheduled");
    // Yang dibaca layar pengajar & admin lewat RLS
    const seen = `select p.full_name, s.start_at is not null as ses, pr.slug from trials t join profiles p on p.id = t.user_id join sessions s on s.id = t.session_id join programs pr on pr.id = t.program_id where t.id = $1`;
    for (const uid of [ids.teacher, ids.admin]) expect(await all(uid, seen, [id])).toEqual([{ full_name: "Pengguna", ses: true, slug: "tahsin" }]);
    expect(await all(ids.ustadzah, seen, [id])).toHaveLength(0);
    expect(await all(ids.teacher, `select teacher_id from teacher_meeting_rooms`)).toEqual([{ teacher_id: ids.teacher }]);
    expect(await all(ids.admin, `select teacher_id from teacher_meeting_rooms`)).toHaveLength(2);
    await fails(call(ids.a, `select rpc_get_join_url($1)`, [t.session_id]), "NHW_TOO_EARLY");
    const result = (uid: string) => call(uid, `select rpc_submit_trial_result($1, true, $2, null, 'group', 'Harakat sudah baik')`, [id, ids.level22]);
    await fails(result(ids.teacher), "NHW_TOO_EARLY");
    await move(t.session_id, "-5 minutes");
    expect(await call(ids.a, `select rpc_get_join_url($1) u`, [t.session_id])).toEqual({ u: ROOM });
    await fails(call(ids.b, `select rpc_get_join_url($1)`, [t.session_id]), "NHW_FORBIDDEN");

    await fails(result(ids.a), "NHW_NOT_FOUND");
    await fails(call(ids.teacher, `select rpc_submit_trial_result($1, true)`, [id]), "NHW_BAD_INPUT");
    await result(ids.teacher);
    expect(await one(`select t.status, t.recommended_level_id = $2 lvl, c.status::text cls, s.status::text ses, (select count(*)::int from rubric_scores) rubrik
      from trials t join classes c on c.id = t.class_id join sessions s on s.id = t.session_id where t.id = $1`, [id, ids.level22]))
      .toEqual({ status: "completed", lvl: true, cls: "completed", ses: "completed", rubrik: 0 });

    await db.query(`update policy_settings set value = '20000' where key = 'honor.trial_per_session'`);
    const month = (await one<{ m: string }>(`select to_char(start_at at time zone 'Asia/Jakarta', 'YYYY-MM-01') m from sessions where id = $1`, [t.session_id])).m;
    await call(ids.admin, `select fn_generate_honor_statement($1, $2::date)`, [ids.teacher, month]);
    expect((await db.query(`select kind, amount_idr::int amount from honor_lines`)).rows).toEqual([{ kind: "trial_session", amount: 20000 }]);
  });

  it("jadwal yang tidak dibayar dilepas, dan transfer terlambat tetap bisa diterima", async () => {
    const start = (await slots(ids.b))[0].slot_start;
    const id = await book(ids.b, start);
    const t = await trial(id);
    const lapse = (o: string) => db.query(`update orders set expires_at = now() - interval '1 minute' where id = $1`, [o]);
    await lapse(t.order_id);
    expect((await slots(ids.c)).some((x) => +x.slot_start === +start)).toBe(true);
    expect((await trial(id)).status).toBe("expired");
    // Jadwalnya diambil orang lain → admin memindahkan dulu, baru mengonfirmasi
    const other = await book(ids.c, start);
    await fails(confirm(t.order_id), "NHW_TRIAL_RESCHEDULE");
    const next = (await slots(ids.b))[5].slot_start;
    await fails(call(ids.b, `select rpc_reschedule_trial($1, $2)`, [id, next]), "NHW_BAD_STATE");
    await call(ids.admin, `select rpc_reschedule_trial($1, $2)`, [id, next]);
    await confirm(t.order_id);
    expect((await trial(id)).status).toBe("scheduled");
    await call(ids.c, `select rpc_cancel_trial($1)`, [other]);
    expect(await one(`select status::text from orders where id = $1`, [(await trial(other)).order_id])).toEqual({ status: "cancelled" });
    // Kedaluwarsa tetapi jadwalnya masih kosong → langsung aktif
    const late = await trial(await book(ids.c, start));
    await lapse(late.order_id);
    await slots(ids.a);
    await confirm(late.order_id);
    expect(await one(`select t.status, s.status::text ses, m.status::text mem from trials t join sessions s on s.id = t.session_id
      join class_members m on m.class_id = t.class_id where t.order_id = $1`, [late.order_id])).toEqual({ status: "scheduled", ses: "scheduled", mem: "active" });
  });

  it("ganti jadwal & batal oleh peserta sampai 12 jam sebelumnya; admin wajib memberi alasan", async () => {
    const id = await book(ids.d, (await slots(ids.d))[0].slot_start);
    const t = await trial(id);
    await confirm(t.order_id);
    const s = await slots(ids.d);
    await fails(call(ids.a, `select rpc_reschedule_trial($1, $2)`, [id, s[2].slot_start]), "NHW_NOT_FOUND");
    await call(ids.d, `select rpc_reschedule_trial($1, $2)`, [id, s[2].slot_start]);
    expect(+(await one<{ start_at: Date }>(`select start_at from sessions where id = $1`, [t.session_id])).start_at).toBe(+s[2].slot_start);
    await move(t.session_id, "6 hours");
    await fails(call(ids.d, `select rpc_reschedule_trial($1, $2)`, [id, s[4].slot_start]), "NHW_TOO_LATE");
    await fails(call(ids.d, `select rpc_cancel_trial($1)`, [id]), "NHW_TOO_LATE");
    await fails(call(ids.admin, `select rpc_cancel_trial($1)`, [id]), "NHW_REASON");
    await call(ids.admin, `select rpc_cancel_trial($1, 'Pengajar sakit')`, [id]);
    expect((await trial(id)).status).toBe("cancelled");
  });

  it("link Zoom hanya bisa diubah pemiliknya atau admin, dan trial terjadwal ikut berubah", async () => {
    await fails(call(ids.a, `select rpc_set_meeting_room($1)`, [ROOM]), "NHW_FORBIDDEN");
    await fails(call(ids.ustadzah, `select rpc_set_meeting_room($1, $2)`, [ROOM, ids.teacher]), "NHW_FORBIDDEN");
    await fails(call(ids.teacher, `select rpc_set_meeting_room('http://x')`), "NHW_BAD_INPUT");
    const t = await trial(await book(ids.e, (await slots(ids.e))[0].slot_start));
    await confirm(t.order_id);
    await call(ids.teacher, `select rpc_set_meeting_room('https://zoom.us/j/222')`);
    expect(await one(`select join_url from session_meeting_links where session_id = $1`, [t.session_id])).toEqual({ join_url: "https://zoom.us/j/222" });
  });

  it("produk trial tidak bisa dibeli langsung, dan tes penempatan rekaman ditutup", async () => {
    const p = await one<{ id: string }>(`select id from products where kind = 'trial'`);
    await fails(call(ids.a, `select rpc_create_order($1, $2)`, [p.id, ids.a]), "NHW_BAD_INPUT");
    await fails(call(ids.a, `select rpc_start_placement($1)`, [ids.program]), "NHW_FEATURE_OFF");
  });
});
