import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { createDb } from "./harness";

/** supabase/demo/demo_seed.sql harus berjalan di atas akun demo dasar & idempoten. */
describe("demo seed", () => {
  it("membuat kelas demo lengkap dan aman dijalankan ulang", async () => {
    const db = await createDb();
    // Stub kolom auth yang dipakai seeder (harness hanya punya kolom minimal)
    await db.exec(`
      alter table auth.users add column instance_id uuid, add column aud text, add column role text,
        add column encrypted_password text, add column email_confirmed_at timestamptz, add column raw_app_meta_data jsonb,
        add column updated_at timestamptz, add column confirmation_token text, add column recovery_token text,
        add column email_change text, add column email_change_token_new text;
      create table auth.identities (id uuid primary key default gen_random_uuid(), provider_id text, user_id uuid,
        identity_data jsonb, provider text, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz);
    `);
    await db.exec(readFileSync("supabase/seed.sql", "utf8"));
    const ym = (y: number) => `${new Date().getFullYear() - y}-01`;
    const base: [string, string, string, number, string?][] = [
      ["peserta@nahwa.test", "Ahmad Peserta", "ikhwan", 28], ["pesertaakhwat@nahwa.test", "Fatimah Peserta", "akhwat", 28],
      ["ustadz@nahwa.test", "Ustadz Fulan", "ikhwan", 25], ["ustadzah@nahwa.test", "Ustadzah Aisyah", "akhwat", 24],
      ["musyrif@nahwa.test", "Musyrif Hasan", "ikhwan", 32], ["dewan@nahwa.test", "Dewan", "ikhwan", 55],
      ["admin@nahwa.test", "Admin", "ikhwan", 32], ["remaja@nahwa.test", "Remaja", "ikhwan", 15, "teen"],
    ];
    const id: Record<string, string> = {};
    for (const [email, name, grp, age, flow] of base) {
      id[email] = await db.signUp(email, { full_name: name, birth_ym: ym(age), learning_group: grp, ...(flow ? { flow } : {}) });
    }
    await db.query(`update auth.users set encrypted_password = 'x' where email = 'peserta@nahwa.test'`);
    await db.exec(`
      insert into teacher_profiles (user_id, display_name, status, can_teach_minors, safeguarding_trained_at)
      values ('${id["ustadz@nahwa.test"]}', 'Ustadz Fulan', 'active', true, now()),
             ('${id["ustadzah@nahwa.test"]}', 'Ustadzah Aisyah', 'active', true, now()),
             ('${id["musyrif@nahwa.test"]}', 'Musyrif Hasan', 'active', true, now());
    `);
    const seed = readFileSync("supabase/demo/demo_seed.sql", "utf8");
    await db.exec(seed);
    await db.exec(seed);
    const r = await db.query<{ title: string; status: string; sesi: number; peserta: number; materi: number }>(
      `select k.title, k.status::text, (select count(*)::int from sessions s where s.class_id = k.id) sesi,
              (select count(*)::int from class_members m where m.class_id = k.id and m.status = 'active') peserta,
              (select count(*)::int from class_session_plans p where p.class_id = k.id) materi
         from classes k where k.id::text like 'dc000000-%' order by k.starts_on`);
    expect(r.rows.map((x) => x.status)).toEqual(["running", "confirmed", "open", "open", "draft"]);
    expect(r.rows.map((x) => x.sesi)).toEqual([8, 8, 8, 8, 0]);
    expect(r.rows.map((x) => x.materi)).toEqual([8, 8, 8, 8, 8]);
    expect(r.rows.map((x) => x.peserta)).toEqual([6, 6, 1, 3, 0]);
    const att = await db.query<{ n: number }>(`select count(*)::int n from attendance`);
    expect(att.rows[0].n).toBeGreaterThan(0);
    const users = await db.query<{ n: number }>(`select count(*)::int n from profiles where email like '%@nahwa.test'`);
    expect(users.rows[0].n).toBe(base.length + 14);
  });
});
