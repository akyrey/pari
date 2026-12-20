import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { activityLog, events, participants } from "@/db/schema";
import { DomainError } from "../errors";

export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type Executor = Database | Transaction;

export interface WriteContext {
  readonly eventId: string;
  /** Family the visitor picked (from localStorage). Convenience attribution, not security. */
  readonly actorParticipantId: string | null;
}

export interface LogEntry {
  readonly action: "create" | "update" | "delete" | "restore";
  readonly entityType: "event" | "participant" | "expense" | "payment" | "attachment";
  readonly entityId: string;
  readonly diff?: Record<string, unknown>;
}

export interface WriteOutcome<T> {
  readonly result: T;
  readonly log: readonly LogEntry[];
  /** Attribute the log to this participant (e.g. a family registering itself). */
  readonly actorOverride?: string;
}

export interface WriteOptions {
  /** Allow writes while the event is settled/archived (e.g. reopen, unarchive). */
  readonly allowClosed?: boolean;
}

/**
 * Upper bounds inside write transactions (SET LOCAL, so they work through the transaction
 * pooler and end with the transaction). A slow query or a lock held by a stuck request fails
 * with a clear error instead of hanging the function until the platform timeout.
 */
export const TRANSACTION_TIMEOUTS = {
  statement: "10s",
  lock: "5s",
  idleInTransaction: "20s",
} as const;

/** One round trip: set_config(..., true) is the function form of SET LOCAL. */
export async function boundTransaction(tx: Transaction): Promise<void> {
  await tx.execute(
    sql`select set_config('statement_timeout', ${TRANSACTION_TIMEOUTS.statement}, true),
      set_config('lock_timeout', ${TRANSACTION_TIMEOUTS.lock}, true),
      set_config('idle_in_transaction_session_timeout', ${TRANSACTION_TIMEOUTS.idleInTransaction}, true)`,
  );
}

/**
 * Runs a write in a transaction that locks the event row, checks it is open, then bumps
 * `events.revision` and appends the returned activity entries. A write that returns no
 * entries changed nothing, so the revision stays put.
 */
export async function withEventWrite<T>(
  db: Database,
  ctx: WriteContext,
  fn: (tx: Transaction) => Promise<WriteOutcome<T>>,
  options: WriteOptions = {},
): Promise<T> {
  return db.transaction(async (tx) => {
    await boundTransaction(tx);
    const [event] = await tx
      .select({ status: events.status })
      .from(events)
      .where(eq(events.id, ctx.eventId))
      .for("update");
    if (!event) throw new DomainError("not_found", "event not found");
    if (event.status !== "open" && !options.allowClosed) {
      throw new DomainError("event_readonly", "event is not open");
    }

    const { result, log, actorOverride } = await fn(tx);
    if (log.length === 0) return result;

    const actor = actorOverride ?? (await resolveActor(tx, ctx));
    await tx
      .update(events)
      .set({ revision: sql`${events.revision} + 1`, updatedAt: sql`now()` })
      .where(eq(events.id, ctx.eventId));
    await tx.insert(activityLog).values(
      log.map((entry) => ({
        eventId: ctx.eventId,
        actorParticipant: actor,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        diff: entry.diff ?? {},
      })),
    );
    return result;
  });
}

async function resolveActor(tx: Transaction, ctx: WriteContext): Promise<string | null> {
  if (!ctx.actorParticipantId) return null;
  const [row] = await tx
    .select({ id: participants.id })
    .from(participants)
    .where(
      and(
        eq(participants.id, ctx.actorParticipantId),
        eq(participants.eventId, ctx.eventId),
        isNull(participants.deletedAt),
      ),
    );
  return row?.id ?? null;
}

/** Compact diff `{ field: [before, after] }` of the fields that changed. */
export function diffFields<T extends Record<string, unknown>>(
  before: T,
  after: T,
): Record<string, [unknown, unknown]> {
  return Object.fromEntries(
    Object.keys(after)
      .filter((key) => before[key] !== after[key])
      .map((key) => [key, [before[key], after[key]]]),
  );
}
