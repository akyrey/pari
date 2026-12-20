import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DatabaseHandle } from "@/db/client";
import { createTestDatabase } from "@/test/db";
import { createEvent } from "./repository";
import { TRANSACTION_TIMEOUTS, withEventWrite } from "./write";

let handle: DatabaseHandle;
beforeAll(async () => {
  handle = await createTestDatabase();
});
afterAll(() => handle.close());

const setting = async (tx: Parameters<Parameters<typeof withEventWrite>[2]>[0], name: string) => {
  const rows = (await tx.execute(sql`select current_setting(${name}) as value`)) as unknown;
  const list = Array.isArray(rows) ? rows : (rows as { rows: unknown[] }).rows;
  return (list[0] as { value: string }).value;
};

describe("withEventWrite", () => {
  it("bounds every write transaction so a stuck query or lock cannot hang the request", async () => {
    const { eventId } = await createEvent(handle.db, {
      name: "Timeouts",
      date: "2026-12-20",
      family: { name: "Rossi", weight: 1, satispayId: null },
    });
    const seen = await withEventWrite(
      handle.db,
      { eventId, actorParticipantId: null },
      async (tx) => ({
        result: {
          statement: await setting(tx, "statement_timeout"),
          lock: await setting(tx, "lock_timeout"),
          idle: await setting(tx, "idle_in_transaction_session_timeout"),
        },
        log: [],
      }),
    );
    expect(seen).toEqual({
      statement: TRANSACTION_TIMEOUTS.statement,
      lock: TRANSACTION_TIMEOUTS.lock,
      idle: TRANSACTION_TIMEOUTS.idleInTransaction,
    });
    // SET LOCAL: the pooled connection goes back without the limits.
    const after = (await handle.db.execute(
      sql`select current_setting('lock_timeout') as value`,
    )) as unknown;
    expect(JSON.stringify(after)).toContain('"value":"0"');
  });
});
