/**
 * Harness uji database: menjalankan seluruh migrasi Supabase di PGlite (Postgres WASM)
 * dengan stub minimal untuk skema `auth` & `storage` dan peran anon/authenticated/service_role.
 * Memungkinkan pengujian RLS dan RPC tanpa Docker.
 */
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const MIGRATIONS_DIR = join(__dirname, "..", "..", "supabase", "migrations");

const SUPABASE_STUB = /* sql */ `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  raw_user_meta_data jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
$$;
create function auth.role() returns text language sql stable as $$
  select nullif(current_setting('request.jwt.claim.role', true), '')
$$;

create schema storage;
grant usage on schema storage to anon, authenticated, service_role;
create table storage.buckets (id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),
  name text, owner uuid, created_at timestamptz default now(), metadata jsonb);
alter table storage.objects enable row level security;
grant all on storage.objects to anon, authenticated, service_role;
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
$$;
`;

export type Db = PGlite & {
  /** Jalankan fn sebagai pengguna terautentikasi (RLS aktif). */
  as: <T>(userId: string | null, fn: (tx: TxLike) => Promise<T>) => Promise<T>;
  /** Buat pengguna via auth.users (memicu handle_new_user). */
  signUp: (email: string, meta: Record<string, unknown>) => Promise<string>;
};

export type TxLike = {
  query: <R = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: R[] }>;
};

/**
 * `family`: fitur di luar MVP (anak/remaja/wali, pelacak hafalan, privat grup/instansi, tes penempatan). Default aktif agar aturannya tetap teruji selama MVP dewasa
 * (di produksi nonaktif lewat migrasi 0029 & 0031; lihat adults-only.test.ts).
 */
export async function createDb({ family = true }: { family?: boolean } = {}): Promise<Db> {
  const pg = new PGlite({ extensions: { btree_gist, pgcrypto } });
  await pg.exec(SUPABASE_STUB);
  const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) {
    const sql = readFileSync(join(MIGRATIONS_DIR, f), "utf8");
    try {
      await pg.exec(sql);
    } catch (e) {
      throw new Error(`Migrasi ${f} gagal: ${(e as Error).message}`);
    }
  }

  if (family) await pg.exec(`update public.policy_settings set value = 'true' where key in ('feature.family', 'feature.memorization', 'feature.private_group', 'feature.private_credits', 'feature.placement_test')`);

  const db = pg as Db;
  db.as = async (userId, fn) =>
    pg.transaction(async (tx) => {
      if (userId) {
        await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]);
        await tx.query(`set local role authenticated`);
      } else {
        await tx.query(`set local role anon`);
      }
      return fn(tx as unknown as TxLike);
    });
  db.signUp = async (email, meta) => {
    const r = await pg.query<{ id: string }>(
      `insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`,
      [email, JSON.stringify(meta)],
    );
    return r.rows[0].id;
  };
  return db;
}
