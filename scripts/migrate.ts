/**
 * Applies pending migrations: `pnpm db:migrate`.
 * With DATABASE_DRIVER=postgres it uses MIGRATION_DATABASE_URL when set (e.g. Supabase's
 * session pooler), otherwise DATABASE_URL.
 */
import { createDatabase } from "../src/db/client";
import { describeDatabaseError } from "../src/db/migrations-admin";

async function main() {
  const driver = process.env.DATABASE_DRIVER === "postgres" ? "postgres" : "pglite";
  const handle =
    driver === "postgres"
      ? await createDatabase({
          driver,
          url: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL,
        })
      : await createDatabase({ driver, dataDir: process.env.PGLITE_DATA_DIR || ".data/pglite" });
  try {
    await handle.migrate();
    console.warn(`Migrations applied (${driver}).`);
  } finally {
    await handle.close();
  }
}

main().catch((error: unknown) => {
  console.error(`Migration failed:\n${describeDatabaseError(error)}`);
  process.exit(1);
});
