/** Migrasi 0031: fitur di luar silabus nonaktif, pembayaran manual, privat 1-1 per kelas tanpa kredit. */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "./harness";

let db: Db;
const ids: Record<string, string> = {};
const ym = `${new Date().getFullYear() - 30}-01`;
const one = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows[0];
const fails = (p: Promise<unknown>, code: string) => expect(p).rejects.toThrow(new RegExp(code));
const call = <T>(uid: string, sql: string, p: unknown[] = []) => db.as(uid, (tx) => tx.query<T>(sql, p)).then((r) => r.rows[0]);
const sched = JSON.stringify([{ weekday: 2, time: "19:30", minutes: 60 }]);
const order = async (uid: string, product: string) => (await call<{ id: string }>(uid, `select rpc_create_order($1, $2) id`, [product, uid])).id;
const open = (uid: string, o: string) => call<{ id: string }>(uid, `select rpc_admin_open_private_class($1, $2, $3, current_date + 3) id`, [o, ids.teacher, sched]);

beforeAll(async () => {
  db = await createDb({ family: false });
  await db.exec(readFileSync("supabase/seed.sql", "utf8"));
  for (const k of ["teacher", "adult", "other", "admin"]) ids[k] = await db.signUp(`${k}@s.id`, { full_name: k, birth_ym: ym, learning_group: "ikhwan" });
  await db.exec(`insert into user_roles (user_id, role) values ('${ids.teacher}', 'teacher'), ('${ids.admin}', 'admin');
    insert into teacher_profiles (user_id, display_name, status) values ('${ids.teacher}', 'Ustadz', 'active');`);
  ids.level = (await one<{ id: string }>(`select l.id from levels l join programs p on p.id = l.program_id where p.slug = 'tahsin' and l.number = 21`)).id;
  ids.private = (await one<{ id: string }>(`select id from products where level_id = $1 and kind = 'private_credits'`, [ids.level])).id;
});

describe("Saklar MVP", () => {
  it("paket privat aktif hanya 12 kelas silabus, Rp100.000 per pertemuan", async () => {
    const r = await db.query<{ ok: boolean; n: number }>(`select bool_and(p.price_idr = l.session_count * 100000 and p.credits = l.session_count and p.max_participants = 1) ok, count(*)::int n
      from products p left join levels l on l.id = p.level_id where p.kind = 'private_credits' and p.active`);
    expect(r.rows[0]).toEqual({ ok: true, n: 12 });
  });

  it("hafalan, kode gabung, kelas instansi, dan booking mandiri ditolak", async () => {
    const item = (await one<{ id: string }>(`select id from memorization_items limit 1`)).id;
    await fails(call(ids.adult, `select rpc_set_memorization_status($1, $2, 'proses')`, [ids.adult, item]), "NHW_FEATURE_OFF");
    await fails(call(ids.adult, `select rpc_join_private_by_code('ABCD1234')`), "NHW_FEATURE_OFF");
    await fails(call(ids.admin, `select rpc_admin_create_private_class('X', $1, $2, 'PT X', 2, 'adult', null, $3, current_date + 3, 4)`, [ids.level, ids.teacher, sched]), "NHW_FEATURE_OFF");
    await fails(call(ids.adult, `select rpc_book_private($1, $2, $3, now() + interval '3 days', 60, 1, $4)`, [ids.adult, ids.teacher, ids.level, ids.private]), "NHW_FEATURE_OFF");
  });

  it("privat: pesan → konfirmasi manual → admin menjadwalkan, tanpa kredit", async () => {
    const o = await order(ids.adult, ids.private);
    expect(await one(`select status::text, total_idr::int total, expires_at > now() + interval '23 hours' long_hold from orders where id = $1`, [o])).toEqual({ status: "pending", total: 400000, long_hold: true });
    await fails(open(ids.admin, o), "NHW_BAD_STATE");
    await fails(call(ids.adult, `select rpc_confirm_manual_payment($1)`, [o]), "NHW_FORBIDDEN");
    await call(ids.admin, `select rpc_confirm_manual_payment($1, 'BSI 10.15')`, [o]);
    await fails(call(ids.admin, `select rpc_confirm_manual_payment($1)`, [o]), "NHW_BAD_STATE");
    expect(await one(`select o.status::text, p.gateway, p.method, (select count(*)::int from credit_ledger) ledger from orders o join payments p on p.order_id = o.id where o.id = $1`, [o]))
      .toEqual({ status: "paid", gateway: "manual", method: "MANUAL", ledger: 0 });
    await fails(open(ids.adult, o), "NHW_FORBIDDEN");
    const cls = (await open(ids.admin, o)).id;
    expect(await one(`select c.status::text, c.capacity, c.level_id = $2 lvl,
        (select count(*)::int from sessions s where s.class_id = c.id) sessions,
        (select count(*)::int from class_session_plans s where s.class_id = c.id) plans,
        (select user_id from class_members m where m.class_id = c.id and m.status = 'active') member
      from classes c where c.id = $1`, [cls, ids.level])).toEqual({ status: "confirmed", capacity: 1, lvl: true, sessions: 4, plans: 4, member: ids.adult });
    await fails(open(ids.admin, o), "NHW_ALREADY");
  });

  it("kelas kelompok: kursi ditahan sampai admin mengonfirmasi, lalu peserta aktif", async () => {
    const c = await one<{ id: string }>(`insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota, status)
      values ('Uji', $1, 'group', 'adult', 'ikhwan', $2, 8, 4, 'open') returning id`, [ids.level, ids.teacher]);
    const p = await one<{ id: string }>(`insert into products (kind, name, price_idr, class_id) values ('group_class', 'Uji', 200000, $1) returning id`, [c.id]);
    const o = await order(ids.other, p.id);
    const st = () => one(`select status::text from class_members where class_id = $1 and user_id = $2`, [c.id, ids.other]);
    expect(await st()).toEqual({ status: "held" });
    await call(ids.admin, `select rpc_confirm_manual_payment($1)`, [o]);
    expect(await st()).toEqual({ status: "active" });
  });

  it("petugas tidak bisa mengonfirmasi pembayarannya sendiri", async () => {
    await fails(call(ids.admin, `select rpc_confirm_manual_payment($1)`, [await order(ids.admin, ids.private)]), "NHW_SELF_APPROVAL");
  });

  it("pengunjung tanpa login melihat katalog kelas yang dibuka saja", async () => {
    for (const [title, status] of [["Katalog buka", "open"], ["Katalog draf", "draft"]]) {
      await db.query(`insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota, status)
        values ($1, $2, 'group', 'adult', 'ikhwan', $3, 10, 4, $4::class_status)`, [title, ids.level, ids.teacher, status]);
    }
    await db.query(`update teacher_profiles set profile_verified_at = now() where user_id = $1`, [ids.teacher]); // hanya profil terverifikasi yang tampil ke publik
    const sql = `select c.title, t.display_name, class_seats_left(c.id) seats from classes c join teacher_profiles t on t.user_id = c.teacher_id where c.title like 'Katalog%'`;
    expect((await db.as(null, (tx) => tx.query(sql))).rows).toEqual([{ title: "Katalog buka", display_name: "Ustadz", seats: 10 }]);
    expect((await db.as(ids.adult, (tx) => tx.query(sql))).rows).toHaveLength(1);
    expect((await db.as(ids.teacher, (tx) => tx.query(sql))).rows).toHaveLength(2);
  });
});
