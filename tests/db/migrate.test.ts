import { describe, it, expect } from "vitest";
import { createDb } from "./harness";

describe("migrasi", () => {
  it("semua migrasi berjalan", async () => {
    const db = await createDb();
    const r = await db.query<{ n: number }>(`select count(*)::int n from information_schema.tables where table_schema='public'`);
    expect(r.rows[0].n).toBeGreaterThan(40);
  });
});
