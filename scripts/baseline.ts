/**
 * For a database whose tables were created by running the drizzle/*.sql files by hand:
 * records those migrations as applied so `pnpm db:migrate` only runs the newer ones.
 * Usage: DATABASE_DRIVER=postgres DATABASE_URL=… pnpm db:baseline
 */
import { createDatabase } from "../src/db/client";
import { baselineMigrations, describeDatabaseError } from "../src/db/migrations-admin";

async function main() {
  const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (process.env.DATABASE_DRIVER !== "postgres" || !url) {
    throw new Error("Set DATABASE_DRIVER=postgres and DATABASE_URL (or MIGRATION_DATABASE_URL).");
  }
  const handle = await createDatabase({ driver: "postgres", url });
  try {
    const result = await baselineMigrations(handle.db, "./drizzle");
    console.warn(`Already recorded: ${result.alreadyRecorded?.join(", ") || "none"}`);
    console.warn(`Recorded now: ${result.recorded.join(", ") || "none"}`);
    console.warn(`Still to apply with db:migrate: ${result.pending.join(", ") || "none"}`);
  } finally {
    await handle.close();
  }
}

main().catch((error: unknown) => {
  console.error(`Baseline failed:\n${describeDatabaseError(error)}`);
  process.exit(1);
});
