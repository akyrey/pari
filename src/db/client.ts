import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Schema = typeof schema;

const DEFAULT_MIGRATIONS = "./drizzle";
export type Database = PgDatabase<PgQueryResultHKT, Schema>;

export type DatabaseConfig =
  | { readonly driver: "pglite"; readonly dataDir: string }
  | {
      readonly driver: "postgres";
      readonly url?: string;
      /** Receives the postgres.js client right after creation (Vercel's pool lifecycle hook). */
      readonly onPool?: (
        client: Parameters<typeof import("@vercel/functions").attachDatabasePool>[0],
      ) => void;
    };

const SECONDS = 1;
const MINUTES = 60 * SECONDS;

/**
 * postgres.js settings for Supabase on serverless. Without an idle timeout, connections that
 * the pooler closed while an instance slept were reused and hung until the platform's
 * 300-second limit. Values are in seconds, as postgres.js expects.
 */
export const POSTGRES_OPTIONS = {
  // The transaction pooler (port 6543) does not support prepared statements.
  prepare: false,
  max: 5,
  idle_timeout: 5 * SECONDS,
  connect_timeout: 10 * SECONDS,
  max_lifetime: 10 * MINUTES,
} as const;

export interface DatabaseHandle {
  readonly driver: DatabaseConfig["driver"];
  readonly db: Database;
  /** Applies pending SQL migrations from ./drizzle. */
  readonly migrate: (migrationsFolder?: string) => Promise<void>;
  readonly close: () => Promise<void>;
}

/**
 * Creates a Drizzle database for either driver. PGlite (embedded Postgres) is used for local
 * development and tests; postgres-js talks to Supabase Postgres in deployed environments.
 */
export async function createDatabase(config: DatabaseConfig): Promise<DatabaseHandle> {
  if (config.driver === "pglite") {
    const [{ PGlite }, { drizzle }] = await Promise.all([
      import("@electric-sql/pglite"),
      import("drizzle-orm/pglite"),
    ]);
    const client = new PGlite(config.dataDir);
    const db = drizzle({ client, schema, casing: "snake_case" });
    const migrate = async (migrationsFolder = DEFAULT_MIGRATIONS) => {
      const { migrate: run } = await import("drizzle-orm/pglite/migrator");
      await run(db, { migrationsFolder });
    };
    return {
      driver: "pglite",
      db: db as unknown as Database,
      migrate,
      close: () => client.close(),
    };
  }

  if (!config.url) throw new Error("A database url is required for the postgres driver");
  const [{ default: postgres }, { drizzle }] = await Promise.all([
    import("postgres"),
    import("drizzle-orm/postgres-js"),
  ]);
  const client = postgres(config.url, POSTGRES_OPTIONS);
  config.onPool?.(client);
  const db = drizzle({ client, schema, casing: "snake_case" });
  const migrate = async (migrationsFolder = DEFAULT_MIGRATIONS) => {
    const { migrate: run } = await import("drizzle-orm/postgres-js/migrator");
    await run(db, { migrationsFolder });
  };
  return { driver: "postgres", db: db as unknown as Database, migrate, close: () => client.end() };
}
