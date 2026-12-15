/** Migrasi 0029: MVP dewasa 18+ — layanan anak, remaja & wali nonaktif (kondisi default produksi). */
import { beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "./harness";

let db: Db;
const ym = (y: number) => `${new Date().getFullYear() - y}-01`;
const fails = (p: Promise<unknown>) => expect(p).rejects.toThrow(/NHW_ADULT_ONLY/);
const meta = (age: number, flow: string) => ({ full_name: "Uji Coba", birth_ym: ym(age), learning_group: "ikhwan", flow });

beforeAll(async () => { db = await createDb({ family: false }); });

describe("MVP dewasa 18+", () => {
  it("dewasa tetap bisa daftar; remaja, wali, anak, dan undangan remaja ditolak", async () => {
    const id = await db.signUp("dewasa@m.id", meta(25, "adult"));
    expect((await db.query(`select status, account_type from profiles where id=$1`, [id])).rows[0]).toEqual({ status: "active", account_type: "adult" });
    await fails(db.signUp("remaja@m.id", meta(16, "teen")));
    await fails(db.signUp("remaja2@m.id", meta(16, "adult")));
    for (const flow of ["guardian", "child", "minor_invite"]) await fails(db.signUp(`${flow}@m.id`, meta(40, flow)));
  });

  it("pendaftar Google di bawah 18 atau sebagai wali ditolak saat onboarding", async () => {
    const id = await db.signUp("google@m.id", { full_name: "Google" });
    const onboard = (age: number, guardian: boolean) => db.as(id, (tx) =>
      tx.query(`select rpc_complete_onboarding('Google', $1, 'ikhwan', 'Asia/Jakarta', p_as_guardian => $2)`, [ym(age), guardian]));
    await fails(onboard(16, false));
    await fails(onboard(30, true));
    await onboard(30, false);
  });

  it("profil anak, undangan remaja, dan ringkasan mingguan orang tua nonaktif", async () => {
    const id = await db.signUp("ortu@m.id", meta(35, "adult"));
    await fails(db.as(id, (tx) => tx.query(`select * from rpc_guardian_add_child('Anak', $1, 'ikhwan')`, [ym(5)])));
    await fails(db.as(id, (tx) => tx.query(`select rpc_guardian_create_minor_invite('Remaja', $1, 'ikhwan', 'r@m.id', '2026-11')`, [ym(15)])));
    expect((await db.query(`select svc_enqueue_guardian_weekly(true) n`)).rows[0]).toEqual({ n: 0 });
  });
});
