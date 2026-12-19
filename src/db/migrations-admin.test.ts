import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createDatabase, type DatabaseHandle } from "./client";
import { baselineMigrations, describeDatabaseError } from "./migrations-admin";

const FOLDER = "./drizzle";
const journal = JSON.parse(readFileSync(`${FOLDER}/meta/_journal.json`, "utf8")) as {
  entries: { tag: string }[];
};
const tags = journal.entries.map((entry) => entry.tag);

let handle: DatabaseHandle | undefined;
afterEach(async () => {
  await handle?.close();
  handle = undefined;
});

/** What the owner did by hand in the Supabase SQL editor: run some migration files. */
async function applyByHand(db: DatabaseHandle["db"], count: number) {
  for (const tag of tags.slice(0, count)) {
    const file = readFileSync(`${FOLDER}/${tag}.sql`, "utf8");
    for (const statement of file.split("--> statement-breakpoint")) {
      if (statement.trim()) await db.execute(sql.raw(statement));
    }
  }
}

describe("baselineMigrations", () => {
  it("records hand-applied migrations so db:migrate continues from there", async () => {
    handle = await createDatabase({ driver: "pglite", dataDir: "memory://" });
    await applyByHand(handle.db, tags.length - 1);

    const result = await baselineMigrations(handle.db, FOLDER);
    expect(result.recorded).toEqual(tags.slice(0, -1));
    expect(result.pending).toEqual(tags.slice(-1));

    await expect(handle.migrate(FOLDER)).resolves.toBeUndefined();
    const again = await baselineMigrations(handle.db, FOLDER);
    expect(again).toEqual({ recorded: [], pending: [], alreadyRecorded: tags });
  });

  it("records nothing on an empty database", async () => {
    handle = await createDatabase({ driver: "pglite", dataDir: "memory://" });
    const result = await baselineMigrations(handle.db, FOLDER);
    expect(result.recorded).toEqual([]);
    expect(result.pending).toEqual(tags);
    await expect(handle.migrate(FOLDER)).resolves.toBeUndefined();
  });
});

describe("describeDatabaseError", () => {
  const wrap = (cause: unknown) =>
    Object.assign(new Error('Failed query: CREATE SCHEMA IF NOT EXISTS "drizzle"'), { cause });

  it("surfaces the underlying cause with a hint, without leaking the URL", () => {
    const cause = Object.assign(
      new Error(
        "getaddrinfo ENOTFOUND db.abcd.supabase.co postgres://postgres:s3cret@db.abcd.supabase.co:5432/postgres",
      ),
      { code: "ENOTFOUND" },
    );
    const text = describeDatabaseError(wrap(cause));
    expect(text).toContain("Failed query");
    expect(text).toContain("ENOTFOUND");
    expect(text).toMatch(/IPv6|pooler/i);
    expect(text).not.toContain("s3cret");
  });

  it("explains authentication and permission failures", () => {
    const auth = Object.assign(new Error("password authentication failed"), { code: "28P01" });
    expect(describeDatabaseError(wrap(auth))).toMatch(/password/i);
    const tenant = new Error("Tenant or user not found");
    expect(describeDatabaseError(wrap(tenant))).toMatch(/postgres\.<project-ref>/);
    const perm = Object.assign(new Error("permission denied for database"), { code: "42501" });
    expect(describeDatabaseError(wrap(perm))).toMatch(/role/i);
    expect(describeDatabaseError("weird")).toBe("weird");
  });
});
