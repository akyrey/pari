import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { createDatabase, type Database, type DatabaseHandle } from "@/db/client";
import { env } from "@/lib/env";

const globalForDb = globalThis as typeof globalThis & { __pariDb?: Promise<DatabaseHandle> };

async function connect(): Promise<DatabaseHandle> {
  const config = env();
  if (config.DATABASE_DRIVER === "postgres") {
    // On Vercel this keeps the instance alive until idle connections are closed cleanly.
    return createDatabase({
      driver: "postgres",
      url: config.DATABASE_URL,
      onPool: attachDatabasePool,
    });
  }
  // Embedded PGlite: migrate on first use so `pnpm dev` needs no setup.
  const handle = await createDatabase({ driver: "pglite", dataDir: config.PGLITE_DATA_DIR });
  await handle.migrate();
  return handle;
}

/** Process-wide database (kept on globalThis to survive dev hot reloads). */
export async function getDb(): Promise<Database> {
  globalForDb.__pariDb ??= connect().catch((error: unknown) => {
    globalForDb.__pariDb = undefined;
    throw error;
  });
  return (await globalForDb.__pariDb).db;
}
