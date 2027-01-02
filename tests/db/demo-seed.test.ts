import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { createDb } from "./harness";

/** supabase/demo/demo_seed.sql harus berjalan di atas akun demo dasar & idempoten. */
describe("demo seed", () => {
  it("satu kelas per level silabus, aman dijalankan ulang, dan bisa direset", async () => {
    const db = await createDb({ family: false });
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
    const base: [string, string, string, number][] = [
      ["peserta@nahwa.test", "Ahmad Peserta", "ikhwan", 28], ["pesertaakhwat@nahwa.test", "Fatimah Peserta", "akhwat", 28],
      ["ustadz@nahwa.test", "Ustadz Fulan", "ikhwan", 25], ["ustadzah@nahwa.test", "Ustadzah Aisyah", "akhwat", 24],
      ["musyrif@nahwa.test", "Musyrif Hasan", "ikhwan", 32], ["dewan@nahwa.test", "Dewan", "ikhwan", 55],
      ["musyrifah@nahwa.test", "Musyrifah Salamah", "akhwat", 33], ["admin@nahwa.test", "Admin", "ikhwan", 32],
    ];
    const id: Record<string, string> = {};
    for (const [email, name, grp, age] of base) {
      id[email] = await db.signUp(email, { full_name: name, birth_ym: ym(age), learning_group: grp });
    }
    await db.query(`update auth.users set encrypted_password = 'x' where email = 'peserta@nahwa.test'`);
    await db.exec(`
      insert into teacher_profiles (user_id, display_name, status) values
        ('${id["musyrif@nahwa.test"]}', 'Musyrif Hasan', 'active'), ('${id["musyrifah@nahwa.test"]}', 'Musyrifah Salamah', 'active');
      insert into teacher_profiles (user_id, display_name, status, supervisor_id) values
        ('${id["ustadz@nahwa.test"]}', 'Ustadz Fulan', 'active', '${id["musyrif@nahwa.test"]}'),
        ('${id["ustadzah@nahwa.test"]}', 'Ustadzah Aisyah', 'active', '${id["musyrifah@nahwa.test"]}');
      insert into user_roles (user_id, role) values
        ('${id["ustadz@nahwa.test"]}', 'teacher'), ('${id["ustadzah@nahwa.test"]}', 'teacher'), ('${id["admin@nahwa.test"]}', 'admin'),
        ('${id["musyrif@nahwa.test"]}', 'musyrif'), ('${id["musyrifah@nahwa.test"]}', 'musyrif');
    `);
    // Profil karangan dari seed lama harus tertimpa label contoh
    await db.exec(`update teacher_profiles set bio = 'Hafiz 30 juz', method_sanad = 'Bersanad' where display_name = 'Ustadz Fulan'`);
    const seed = readFileSync("supabase/demo/demo_seed.sql", "utf8");
    const reset = readFileSync("supabase/demo/demo_reset.sql", "utf8");
    const one = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows[0];
    const rekening = async () => (await one(`select value #>> '{}' v from policy_settings where key = 'payment.manual_instructions'`)).v;
    const check = async () => {
      expect(await rekening()).toContain("JANGAN TRANSFER");
      expect(await one(`select (select count(*)::int from classes where id::text like 'dc000000-%' and learning_group is null) campuran,
          (select count(*)::int from teacher_profiles where headline like 'Profil contoh:%' and bio like 'Profil contoh%' and method_sanad is null) profil`))
        .toEqual({ campuran: 12, profil: 4 });
      const r = await db.query<{ k: string; status: string; sesi: number; peserta: number; materi: number; rp: number }>(
        `select right(k.id::text, 4) k, k.status::text, (select count(*)::int from sessions s where s.class_id = k.id) sesi,
                (select count(*)::int from class_members m where m.class_id = k.id and m.status in ('active', 'completed')) peserta,
                (select count(*)::int from class_session_plans p where p.class_id = k.id) materi, (p.price_idr / 1000)::int rp
           from classes k join products p on p.id = k.price_product_id where k.id::text like 'dc000000-%' order by k.id`);
      expect(Object.fromEntries(r.rows.map((x) => [x.k, [x.status, x.sesi, x.peserta, x.materi, x.rp]]))).toEqual({
        a021: ["open", 4, 3, 4, 200], a022: ["open", 4, 4, 4, 200], a023: ["running", 4, 5, 4, 200],
        a024: ["confirmed", 4, 4, 4, 200], a025: ["running", 6, 4, 6, 300], a026: ["draft", 0, 0, 8, 400],
        b021: ["completed", 6, 5, 6, 300], b022: ["open", 6, 3, 6, 300], b023: ["confirmed", 6, 6, 6, 300],
        b024: ["running", 6, 4, 6, 300], b025: ["running", 4, 4, 4, 200], b026: ["draft", 0, 0, 4, 200],
      });
      expect(await one(`select (select count(*)::int from certificates) sertifikat, (select count(*)::int from level_exams where status = 'scored') antre,
          (select count(*)::int from orders where status = 'pending') pending, (select count(*)::int from orders where status = 'paid') lunas,
          (select count(*)::int from credit_ledger) kredit, (select count(*)::int from notifications where sent_at is null) notif`))
        .toEqual({ sertifikat: 3, antre: 4, pending: 2, lunas: 5, kredit: 0, notif: 0 });
      // Satu trial per status; 4 di antaranya sudah dibayar, 1 menunggu
      expect((await db.query<{ status: string }>(`select status from trials order by status`)).rows.map((r) => r.status))
        .toEqual(["cancelled", "completed", "expired", "no_show", "pending_payment", "scheduled"]);
    };
    await db.exec(seed);
    await db.exec(seed);
    await check();
    expect((await one(`select count(*)::int n from profiles where email like '%@nahwa.test'`)).n).toBe(base.length + 21);

    await db.exec(reset);
    expect(await rekening()).toBe("");
    expect(await one(`select (select count(*)::int from classes) kelas, (select count(*)::int from orders) pesanan,
        (select count(*)::int from demo_backup.classes) cadangan, (select count(*)::int from levels where status = 'published') terbit`))
      .toEqual({ kelas: 0, pesanan: 0, cadangan: 18, terbit: 12 });
    const taught = await db.as(null, (tx) => tx.query<{ code: string }>(`select code from syllabus_topics where id in (select rpc_taught_topics())`));
    const codes = taught.rows.map((x) => x.code);
    expect(codes).toContain("tahsin.tajwid.gharib");
    expect(codes).not.toContain("pai.fiqh.ibadah.haji_umrah");
    expect(codes).not.toContain("pai.hafalan.doa.kendaraan");

    await db.exec(seed);
    await check();

    // Akun asli di kelas demo menggagalkan reset
    const real = await db.signUp("asli@x.id", { full_name: "Asli", birth_ym: ym(30), learning_group: "akhwat" });
    await db.query(`insert into class_members (class_id, user_id, status) values ('dc000000-0000-4000-8000-00000000a021', $1, 'active')`, [real]);
    await expect(db.exec(reset)).rejects.toThrow(/akun atau order asli/);
  }, 30_000);
});
