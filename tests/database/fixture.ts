import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

export async function migrate(
  before?: (db: PGlite, filename: string) => Promise<void>,
) {
  const db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated;
    grant select on storage.objects to authenticated;
    create schema auth;
    grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key, email_confirmed_at timestamptz, email text, created_at timestamptz default now());
    create table auth.sessions (id uuid primary key, user_id uuid references auth.users(id) on delete cascade, not_after timestamptz);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
  `);
  const directory = new URL("../../supabase/migrations/", import.meta.url);
  for (const filename of (await readdir(directory))
    .filter((name) => name.endsWith(".sql"))
    .sort()) {
    await before?.(db, filename);
    await db.exec(await readFile(new URL(filename, directory), "utf8"));
  }
  return db;
}

export async function actor(db: PGlite, subject?: string) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [
    subject ?? "",
  ]);
  await db.exec(subject ? "set role authenticated" : "set role anon");
}
