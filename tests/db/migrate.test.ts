import { describe, it, expect } from "vitest";
import { createDb } from "./harness";

describe("migrasi", () => {
  it("semua migrasi berjalan", async () => {
    const db = await createDb();
    const r = await db.query<{ n: number }>(`select count(*)::int n from information_schema.tables where table_schema='public'`);
    expect(r.rows[0].n).toBeGreaterThan(40);
  });
});

describe("seed", () => {
  it("seed.sql berjalan & idempoten", async () => {
    const { readFileSync } = await import("node:fs");
    const db = await createDb();
    const seed = readFileSync("supabase/seed.sql", "utf8");
    await db.exec(seed);
    await db.exec(seed);
    const r = await db.query<{ n: number }>(`select count(*)::int n from levels`);
    expect(r.rows[0].n).toBe(28); // kurikulum lama & anak + 12 kelas dewasa (Tahsin 21–26, Agama Islam 21–26)
    const p = await db.query<{ n: number }>(`select count(*)::int n from products`);
    expect(p.rows[0].n).toBe(19); // trial + 6 paket lama (nonaktif) + 12 privat per kelas silabus
    const pp = await db.query<{ n: number }>(`select count(*)::int n from placement_passages`);
    expect(pp.rows[0].n).toBe(6); // 5 potongan bertingkat + Surat Al-Fatihah (0027)
  });
});
