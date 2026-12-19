import { sql } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { readFileSync } from "node:fs";
import type { Database } from "./client";

const CREATE_TABLE = /CREATE TABLE(?: IF NOT EXISTS)? "([a-z_]+)"/g;

interface Row {
  readonly [key: string]: unknown;
}

async function rows(db: Database, query: ReturnType<typeof sql>): Promise<Row[]> {
  const result: unknown = await db.execute(query);
  if (Array.isArray(result)) return result as Row[];
  return ((result as { rows?: Row[] }).rows ?? []) as Row[];
}

async function tableExists(db: Database, name: string): Promise<boolean> {
  const [row] = await rows(db, sql`select to_regclass(${`public.${name}`}) is not null as present`);
  return row?.present === true;
}

export interface BaselineResult {
  /** Migrations newly marked as applied. */
  readonly recorded: string[];
  /** Migrations whose tables are missing: `db:migrate` will apply them. */
  readonly pending: string[];
  readonly alreadyRecorded?: string[];
}

/**
 * For databases set up by running the SQL files by hand: marks every leading migration whose
 * tables all exist as applied in Drizzle's journal (`drizzle.__drizzle_migrations`), using the
 * same hash and timestamp the migrator would, so `db:migrate` resumes from the first missing one.
 */
export async function baselineMigrations(db: Database, folder: string): Promise<BaselineResult> {
  const journal = JSON.parse(readFileSync(`${folder}/meta/_journal.json`, "utf8")) as {
    entries: { tag: string }[];
  };
  const migrations = readMigrationFiles({ migrationsFolder: folder });
  await db.execute(sql`create schema if not exists drizzle`);
  await db.execute(
    sql`create table if not exists drizzle.__drizzle_migrations (id serial primary key, hash text not null, created_at bigint)`,
  );
  const known = new Set(
    (await rows(db, sql`select hash from drizzle.__drizzle_migrations`)).map((r) => String(r.hash)),
  );

  const recorded: string[] = [];
  const alreadyRecorded: string[] = [];
  let index = 0;
  for (; index < migrations.length; index += 1) {
    const migration = migrations[index]!;
    const tag = journal.entries[index]!.tag;
    if (known.has(migration.hash)) {
      alreadyRecorded.push(tag);
      continue;
    }
    const tables = [...migration.sql.join("\n").matchAll(CREATE_TABLE)].map((m) => m[1]!);
    const applied =
      tables.length > 0 &&
      (await Promise.all(tables.map((t) => tableExists(db, t)))).every(Boolean);
    if (!applied) break;
    await db.execute(
      sql`insert into drizzle.__drizzle_migrations (hash, created_at) values (${migration.hash}, ${migration.folderMillis})`,
    );
    recorded.push(tag);
  }
  const pending = journal.entries.slice(index).map((entry) => entry.tag);
  return alreadyRecorded.length > 0
    ? { recorded, pending, alreadyRecorded }
    : { recorded, pending };
}

const URL_PATTERN = /postgres(?:ql)?:\/\/\S+/gi;

const HINTS: readonly [RegExp, string][] = [
  [
    /ENOTFOUND|ENETUNREACH|EHOSTUNREACH|ETIMEDOUT|ECONNREFUSED/,
    "Cannot reach the database host. Supabase's direct host (db.<project-ref>.supabase.co) is IPv6-only: use the Session pooler connection string (…pooler.supabase.com:5432) instead.",
  ],
  [
    /28P01|password authentication failed/i,
    "Wrong database password: reset it in Supabase → Project Settings → Database, then update the URL.",
  ],
  [
    /Tenant or user not found/i,
    "With the pooler the user name must be postgres.<project-ref>, exactly as shown in Supabase → Connect.",
  ],
  [
    /42501|permission denied/i,
    "The database role lacks privileges: connect as the postgres role from Supabase → Connect.",
  ],
  [/SSL|certificate/i, "TLS problem: append ?sslmode=require to the connection string."],
];

/** Readable, secret-free explanation of a migration failure, including nested causes. */
export function describeDatabaseError(error: unknown): string {
  const parts: string[] = [];
  let current: unknown = error;
  for (let depth = 0; current && depth < 5; depth += 1) {
    if (current instanceof Error) {
      const code = "code" in current && current.code ? ` [${String(current.code)}]` : "";
      parts.push(`${current.message}${code}`);
      current = current.cause;
    } else {
      parts.push(String(current));
      current = undefined;
    }
  }
  const text = parts.join("\n  caused by: ").replace(URL_PATTERN, "[database-url]");
  const hint = HINTS.find(([pattern]) => pattern.test(text))?.[1];
  return hint ? `${text}\n\nHint: ${hint}` : text;
}
