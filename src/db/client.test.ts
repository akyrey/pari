import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createDatabase, POSTGRES_OPTIONS } from "./client";

describe("createDatabase", () => {
  it("connects to an in-memory PGlite database", { timeout: 20_000 }, async () => {
    const { db, close } = await createDatabase({ driver: "pglite", dataDir: "memory://" });
    const result = await db.execute(sql`select 41 + 1 as answer`);
    expect(JSON.stringify(result)).toContain('"answer":42');
    await close();
  });

  it("rejects the postgres driver without a URL", async () => {
    await expect(createDatabase({ driver: "postgres" })).rejects.toThrow(/url/i);
  });

  it("closes idle postgres connections and fails fast instead of hanging on dead sockets", () => {
    // Supabase's pooler drops idle sockets while a serverless instance sleeps; reusing one
    // hung requests until the platform timeout.
    expect(POSTGRES_OPTIONS.prepare).toBe(false);
    expect(POSTGRES_OPTIONS.idle_timeout).toBeGreaterThan(0);
    expect(POSTGRES_OPTIONS.idle_timeout).toBeLessThanOrEqual(10);
    expect(POSTGRES_OPTIONS.connect_timeout).toBeLessThanOrEqual(10);
    expect(POSTGRES_OPTIONS.max_lifetime).toBeGreaterThan(0);
  });

  it("applies the SQL migrations", async () => {
    const handle = await createDatabase({ driver: "pglite", dataDir: "memory://" });
    await handle.migrate();
    const result = await handle.db.execute(
      sql`select count(*)::int as n from information_schema.tables where table_name in ('events', 'participants')`,
    );
    expect(JSON.stringify(result)).toContain('"n":2');
    await handle.close();
  });
});
