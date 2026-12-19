import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Schema = typeof schema;
export type Database = PgDatabase<PgQueryResultHKT, Schema>;

export type DatabaseConfig =
  | { readonly driver: "pglite"; readonly dataDir: string }
  | { readonly driver: "postgres"; readonly url?: string };

export interface DatabaseHandle {
  readonly db: Database;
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
    const db = drizzle({ client, schema, casing: "snake_case" }) as unknown as Database;
    return { db, close: () => client.close() };
  }

  if (!config.url) throw new Error("A database url is required for the postgres driver");
  const [{ default: postgres }, { drizzle }] = await Promise.all([
    import("postgres"),
    import("drizzle-orm/postgres-js"),
  ]);
  // prepare: false keeps us compatible with Supabase's transaction pooler.
  const client = postgres(config.url, { prepare: false, max: 5 });
  const db = drizzle({ client, schema, casing: "snake_case" }) as unknown as Database;
  return { db, close: () => client.end() };
}
