import { createDatabase, type DatabaseHandle } from "@/db/client";

/** A fresh, migrated in-memory Postgres (PGlite) for one test file. */
export async function createTestDatabase(): Promise<DatabaseHandle> {
  const handle = await createDatabase({ driver: "pglite", dataDir: "memory://" });
  await handle.migrate();
  return handle;
}
