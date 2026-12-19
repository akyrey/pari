import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createDatabase } from "./client";

describe("createDatabase", () => {
  it("connects to an in-memory PGlite database", async () => {
    const { db, close } = await createDatabase({ driver: "pglite", dataDir: "memory://" });
    const result = await db.execute(sql`select 41 + 1 as answer`);
    expect(JSON.stringify(result)).toContain('"answer":42');
    await close();
  });

  it("rejects the postgres driver without a URL", async () => {
    await expect(createDatabase({ driver: "postgres" })).rejects.toThrow(/url/i);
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
