import "server-only";
import { eq, sql } from "drizzle-orm";
import { expenses, participants, payments } from "@/db/schema";
import { DomainError } from "../errors";
import type { Executor } from "./write";

/**
 * Caps on all rows ever created per event, soft-deleted ones included. The live limits
 * (SPEC §8.4) alone would let a create/delete loop grow an event without bound.
 */
export const LIFETIME_LIMITS = {
  participants: 200,
  expenses: 2000,
  payments: 2000,
} as const;

type Kind = keyof typeof LIFETIME_LIMITS;

const TABLES = { participants, expenses, payments } as const;

/** Must run under the event lock (withEventWrite) so concurrent inserts cannot race it. */
export async function assertLifetimeCapacity(
  tx: Executor,
  kind: Kind,
  eventId: string,
  cap: number = LIFETIME_LIMITS[kind],
): Promise<void> {
  const table = TABLES[kind];
  const [row] = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(table)
    .where(eq(table.eventId, eventId));
  if ((row?.count ?? 0) >= cap) {
    throw new DomainError("limit_reached", `too many ${kind} over the event's lifetime`, {
      reason: "lifetime",
      limit: cap,
    });
  }
}
