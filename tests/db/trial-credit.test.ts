/** Migrasi 0037–0038: kelas dewasa campuran, dan biaya trial dipotong dari kelas pertama. */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "./harness";

let db: Db;
const ids: Record<string, string> = {};
const ym = `${new Date().getFullYear() - 30}-01`;
const one = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows[0];
const fails = (p: Promise<unknown>, code: string) => expect(p).rejects.toThrow(new RegExp(code));
const call = async <T>(uid: string, sql: string, p: unknown[] = []) => (await db.as(uid, (tx) => tx.query<T>(sql, p))).rows[0];
const order = async (uid: string, product: string, cls: string | null = null, promo: string | null = null) =>
  (await call<{ id: string }>(uid, `select rpc_create_order($1, $2, $3, $4) id`, [product, uid, cls, promo])).id;
const bill = (o: string) => one(`select subtotal_idr::int sub, discount_idr::int disc, trial_credit_idr::int trial, total_idr::int total, status::text from orders where id = $1`, [o]);
const confirm = (o: string) => call(ids.admin, `select rpc_confirm_manual_payment($1)`, [o]);
const credit = (uid: string) => call<{ amount: number; held: boolean }>(uid, `select amount_idr::int amount, pending_order is not null held from rpc_trial_credit()`);

/** Peserta baru yang trialnya lunas dan sesinya sudah lewat `ago` (mis. '1 hour'). */
let hour = 0;
async function afterTrial(name: string, ago: string, status = "completed") {
  const uid = await db.signUp(`${name}@c.id`, { full_name: name, birth_ym: ym, learning_group: "ikhwan" });
  const s = (await db.as(uid, (tx) => tx.query<{ slot_start: Date }>(`select slot_start from rpc_trial_slots(14)`))).rows;
  const id = (await call<{ id: string }>(uid, `select rpc_book_trial($1, $2) id`, [ids.program, s[hour++].slot_start])).id;
  const t = await one<{ order_id: string; session_id: string }>(`select order_id, session_id from trials where id = $1`, [id]);
  await confirm(t.order_id);
  // Geser sedikit per peserta agar sesi pengajar yang sama tidak bertabrakan
  await db.query(`update sessions set start_at = now() - $2::interval - make_interval(mins => $3 * 31 + 30), end_at = now() - $2::interval - make_interval(mins => $3 * 31) where id = $1`, [t.session_id, ago, hour]);
  await db.query(`update trials set status = $2 where id = $1`, [id, status]);
  return uid;
}

beforeAll(async () => {
  db = await createDb({ family: false });
  await db.exec(readFileSync("supabase/seed.sql", "utf8"));
  for (const k of ["teacher", "pria", "wanita", "admin"])
    ids[k] = await db.signUp(`${k}@c.id`, { full_name: k, birth_ym: ym, learning_group: k === "wanita" ? "akhwat" : "ikhwan" });
  await db.exec(`insert into user_roles (user_id, role) values ('${ids.admin}', 'admin'), ('${ids.teacher}', 'teacher');
    insert into teacher_profiles (user_id, display_name, status, max_sessions_per_day) values ('${ids.teacher}', 'T', 'active', 20);
    insert into teacher_availability (teacher_id, weekday, start_time, end_time) select '${ids.teacher}', g, '08:00', '12:00' from generate_series(0, 6) g;`);
  await call(ids.teacher, `select rpc_set_meeting_room('https://zoom.us/j/1')`);
  ids.program = (await one<{ id: string }>(`select id from programs where slug = 'tahsin'`)).id;
  ids.level = (await one<{ id: string }>(`select id from levels where program_id = $1 and number = 21`, [ids.program])).id;
  ids.priv = (await one<{ id: string }>(`select id from products where kind = 'private_credits' and level_id = $1 and active`, [ids.level])).id;
  ids.mixed = (await one<{ id: string }>(`insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota, status)
    values ('Campuran', $1, 'group', 'adult', null, $2, 10, 4, 'open') returning id`, [ids.level, ids.teacher])).id;
  ids.group = (await one<{ id: string }>(`insert into products (kind, name, class_id, price_idr) values ('group_class', 'Campuran', $1, 200000) returning id`, [ids.mixed])).id;
});

describe("Kelas dewasa campuran", () => {
  it("laki-laki dan perempuan bisa mendaftar; kelas khusus tetap menolak kelompok lain", async () => {
    for (const u of [ids.pria, ids.wanita]) await confirm(await order(u, ids.group, ids.mixed));
    expect(await one(`select count(*)::int n from class_members where class_id = $1 and status = 'active'`, [ids.mixed])).toEqual({ n: 2 });
    const c = await one<{ id: string }>(`insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota, status)
      values ('Ikhwan', $1, 'group', 'adult', 'ikhwan', $2, 10, 4, 'open') returning id`, [ids.level, ids.teacher]);
    const p = await one<{ id: string }>(`insert into products (kind, name, class_id, price_idr) values ('group_class', 'Ikhwan', $1, 200000) returning id`, [c.id]);
    await fails(order(ids.wanita, p.id, c.id), "NHW_GROUP_MISMATCH");
  });
});

describe("Potongan trial", () => {
  it("kelas pertama dipotong sekali, kelas berikutnya harga penuh", async () => {
    const u = await afterTrial("satu", "1 hour");
    expect(await credit(u)).toEqual({ amount: 50000, held: false });
    const a = await order(u, ids.group, ids.mixed);
    expect(await bill(a)).toEqual({ sub: 200000, disc: 50000, trial: 50000, total: 150000, status: "pending" });
    // Sedang dipakai pesanan yang belum dibayar → pesanan lain tidak ikut dipotong
    expect(await credit(u)).toEqual({ amount: 50000, held: true });
    expect(await bill(await order(u, ids.priv))).toMatchObject({ trial: 0, total: 400000 });
    // Memesan ulang kelas yang sama mengganti pesanan lama, potongannya ikut
    const again = await order(u, ids.group, ids.mixed);
    expect((await bill(a)).status).toBe("cancelled");
    expect(await bill(again)).toMatchObject({ trial: 50000, total: 150000 });
    await confirm(again);
    expect(await credit(u)).toBeUndefined();
    expect(await bill(await order(u, ids.priv))).toMatchObject({ trial: 0, total: 400000 });
  });

  it("berlaku untuk privat dan sebelum pengajar menulis hasil, tetapi tidak setelah 7 hari atau bila tidak hadir", async () => {
    expect(await bill(await order(await afterTrial("belumhasil", "2 hours", "scheduled"), ids.priv))).toMatchObject({ trial: 50000, total: 350000 });
    expect(await bill(await order(await afterTrial("hampir", "6 days"), ids.priv))).toMatchObject({ trial: 50000 });
    expect(await bill(await order(await afterTrial("telat", "7 days"), ids.priv))).toMatchObject({ trial: 0, total: 400000 });
    expect(await bill(await order(await afterTrial("absen", "3 hours", "no_show"), ids.priv))).toMatchObject({ trial: 0 });
  });

  it("digabung dengan promo tanpa membuat total minus, dan bisa dimatikan", async () => {
    await db.exec(`insert into promo_codes (code, amount_off) values ('HAMPIR', 380000)`);
    const u = await afterTrial("promo", "4 hours");
    expect(await bill(await order(u, ids.priv, null, "HAMPIR"))).toMatchObject({ disc: 400000, trial: 20000, total: 0 });
    const v = await afterTrial("mati", "5 hours");
    await db.exec(`update policy_settings set value = '0' where key = 'trial.credit_days'`);
    expect(await credit(v)).toBeUndefined();
    await db.exec(`update policy_settings set value = '7' where key = 'trial.credit_days'`);
  });

  it("transfer terlambat ditolak bila potongannya sudah dipakai pesanan lain", async () => {
    const u = await afterTrial("lambat", "8 hours");
    const old = await order(u, ids.priv);
    await db.query(`update orders set expires_at = now() - interval '1 minute' where id = $1`, [old]);
    const next = await order(u, ids.group, ids.mixed);
    expect((await bill(old)).status).toBe("expired");
    expect(await bill(next)).toMatchObject({ trial: 50000 });
    await fails(confirm(old), "NHW_TRIAL_CREDIT_USED");
    await confirm(next);
  });

  it("transfer terlambat tetap diterima bila potongannya belum dipakai lagi", async () => {
    const u = await afterTrial("terima", "9 hours");
    const o = await order(u, ids.priv);
    await db.query(`update orders set status = 'expired' where id = $1`, [o]);
    await confirm(o);
    expect((await bill(o)).status).toBe("paid");
  });

  it("fungsi internal tidak bisa dipanggil peserta", async () => {
    await fails(call(ids.pria, `select * from fn_trial_credit($1)`, [ids.wanita]), "permission denied");
  });
});
