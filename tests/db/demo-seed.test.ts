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
    const r = await db.query<{ k: string; status: string; sesi: number; peserta: number; materi: number }>(
      `select right(k.id::text, 2) k, k.status::text, (select count(*)::int from sessions s where s.class_id = k.id) sesi,
              (select count(*)::int from class_members m where m.class_id = k.id and m.status = 'active') peserta,
              (select count(*)::int from class_session_plans p where p.class_id = k.id) materi
         from classes k where k.id::text like 'dc000000-%' order by k.id`);
    const by = Object.fromEntries(r.rows.map((x) => [x.k, [x.status, x.sesi, x.peserta, x.materi]]));
    expect(by).toEqual({
      "0a": ["running", 8, 6, 8], "0b": ["confirmed", 8, 6, 8], "0c": ["open", 8, 3, 8], "0d": ["open", 8, 1, 8], "0e": ["draft", 0, 0, 8],
      "0f": ["running", 8, 5, 8], "10": ["open", 8, 3, 8], "11": ["confirmed", 8, 6, 8], "12": ["open", 8, 3, 8], "13": ["running", 12, 6, 12],
      "14": ["running", 4, 3, 8], "15": ["running", 8, 6, 8],
    });
    const att = await db.query<{ n: number; scored: number }>(`select count(*)::int n, count(score)::int scored from attendance`);
    expect(att.rows[0].n).toBeGreaterThan(0);
    expect(att.rows[0].scored).toBeGreaterThan(0);
    const users = await db.query<{ n: number }>(`select count(*)::int n from profiles where email like '%@nahwa.test'`);
    expect(users.rows[0].n).toBe(base.length + 14);
    const kids = await db.query<{ n: number }>(
      `select count(*)::int n from profiles p join guardian_links g on g.minor_user_id = p.id and g.status = 'active' where p.account_type = 'child'`);
    expect(kids.rows[0].n).toBe(7);
    const credit = await db.query<{ n: number }>(`select credit_balance_product(user_id, product_id) n from credit_ledger where id = 'dc200000-0000-4000-8000-000000000001'`);
    expect(credit.rows[0].n).toBe(4);
  });
});
