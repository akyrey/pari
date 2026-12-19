/** Applies pending migrations to the configured database: `pnpm db:migrate`. */
import { createDatabase } from "../src/db/client";

async function main() {
  const driver = process.env.DATABASE_DRIVER === "postgres" ? "postgres" : "pglite";
  const handle =
    driver === "postgres"
      ? await createDatabase({ driver, url: process.env.DATABASE_URL })
      : await createDatabase({ driver, dataDir: process.env.PGLITE_DATA_DIR || ".data/pglite" });
  await handle.migrate();
  await handle.close();
  console.warn(`Migrations applied (${driver}).`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Migration failed");
  process.exit(1);
});
