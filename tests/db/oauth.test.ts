/**
 * Daftar/masuk dengan Google: Supabase membuat auth.users dengan metadata dari Google
 * (full_name/name, avatar_url, email) TANPA tanggal lahir & kelompok belajar.
 * Trigger handle_new_user harus tetap membuat profil (belum lengkap), lalu onboarding melengkapinya.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "./harness";

let db: Db;
const ym = (y: number) => `${new Date().getFullYear() - y}-01`;
const one = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows[0];
const googleMeta = (name: string) => ({ full_name: name, name, avatar_url: "https://lh3.googleusercontent.com/a/x", email_verified: true, iss: "https://accounts.google.com" });

beforeAll(async () => {
  db = await createDb();
});

describe("Daftar/masuk dengan Google", () => {
  it("pengguna Google baru → profil dibuat tanpa tanggal lahir (wajib onboarding)", async () => {
    const id = await db.signUp("budi.google@gmail.com", googleMeta("Budi Santoso"));
    const p = await one<{ full_name: string; birth_year_month: string | null; learning_group: string | null }>(
      `select full_name, birth_year_month, learning_group from profiles where id=$1`, [id]);
    expect(p.full_name).toBe("Budi Santoso");
    expect(p.birth_year_month).toBeNull();
    expect(p.learning_group).toBeNull();
  });

  it("onboarding melengkapi profil dewasa dan aktif", async () => {
    const id = await db.signUp("siti.google@gmail.com", googleMeta("Siti Aminah"));
    await db.as(id, (tx) => tx.query(`select rpc_complete_onboarding('Siti Aminah', $1, 'akhwat', 'Asia/Jakarta', p_as_guardian => false)`, [ym(28)]));
    const p = await one<{ birth_year_month: string | null; learning_group: string; status: string }>(
      `select birth_year_month, learning_group, status from profiles where id=$1`, [id]);
    expect(p.birth_year_month).not.toBeNull();
    expect(p.learning_group).toBe("akhwat");
    expect(p.status).toBe("active");
  });

  it("onboarding sebagai wali memberi peran wali", async () => {
    const id = await db.signUp("ayah.google@gmail.com", googleMeta("Ayah Wali"));
    await db.as(id, (tx) => tx.query(`select rpc_complete_onboarding('Ayah Wali', $1, 'ikhwan', 'Asia/Jakarta', p_as_guardian => true)`, [ym(40)]));
    const r = await one<{ n: number }>(`select count(*)::int n from user_roles where user_id=$1 and role='guardian'`, [id]);
    expect(r.n).toBe(1);
  });

  it("onboarding remaja → menunggu persetujuan wali", async () => {
    const id = await db.signUp("remaja.google@gmail.com", googleMeta("Remaja Google"));
    await db.as(id, (tx) => tx.query(`select rpc_complete_onboarding('Remaja Google', $1, 'ikhwan', 'Asia/Jakarta', p_as_guardian => false)`, [ym(15)]));
    const p = await one<{ status: string }>(`select status from profiles where id=$1`, [id]);
    expect(p.status).toBe("pending_guardian");
  });

  it("nama Google kosong → pakai bagian depan email", async () => {
    const id = await db.signUp("tanpanama@gmail.com", { email_verified: true });
    const p = await one<{ full_name: string }>(`select full_name from profiles where id=$1`, [id]);
    expect(p.full_name).toBe("tanpanama");
  });
});
