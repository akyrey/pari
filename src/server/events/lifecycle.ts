import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import type { Database } from "@/db/client";
import { attachments, events, expenses, payments } from "@/db/schema";
import { DomainError } from "../errors";
import { settleIfBalanced } from "../settlement/repository";
import type { StorageDriver } from "../storage/types";
import { boundTransaction, withEventWrite, type Transaction, type WriteContext } from "./write";

type Status = (typeof events.$inferSelect)["status"];

async function currentStatus(tx: Transaction, eventId: string): Promise<Status> {
  const [row] = await tx
    .select({ status: events.status })
    .from(events)
    .where(eq(events.id, eventId));
  if (!row) throw new DomainError("not_found", "event not found");
  return row.status;
}

const statusLog = (eventId: string, from: Status, to: Status) => [
  {
    action: "update" as const,
    entityType: "event" as const,
    entityId: eventId,
    diff: { status: [from, to] },
  },
];

/** Freezes the event read-only for everyone (SPEC §5.1); reversible. */
export async function archiveEvent(db: Database, ctx: WriteContext): Promise<void> {
  await withEventWrite(
    db,
    ctx,
    async (tx) => {
      const from = await currentStatus(tx, ctx.eventId);
      if (from === "archived") return { result: undefined, log: [] };
      await tx.update(events).set({ status: "archived" }).where(eq(events.id, ctx.eventId));
      return { result: undefined, log: statusLog(ctx.eventId, from, "archived") };
    },
    { allowClosed: true },
  );
}

/** Back to "open", or straight to "settled" when the balances are already all zero. */
export async function unarchiveEvent(db: Database, ctx: WriteContext): Promise<void> {
  await withEventWrite(
    db,
    ctx,
    async (tx) => {
      if ((await currentStatus(tx, ctx.eventId)) !== "archived") {
        return { result: undefined, log: [] };
      }
      await tx.update(events).set({ status: "open" }).where(eq(events.id, ctx.eventId));
      const to = (await settleIfBalanced(tx, ctx.eventId)) ? "settled" : "open";
      return { result: undefined, log: statusLog(ctx.eventId, "archived", to) };
    },
    { allowClosed: true },
  );
}

const sameName = (a: string, b: string) =>
  a.trim().toLocaleLowerCase("it") === b.trim().toLocaleLowerCase("it");

/**
 * Deletes the event and everything in it, including stored files (SPEC §5.1). The caller must
 * type the event's name. The event is archived first so no upload can start meanwhile; if
 * removing files fails it stays archived and the delete can simply be retried.
 */
export async function deleteEventPermanently(
  db: Database,
  storage: StorageDriver,
  ctx: WriteContext,
  confirmName: string,
): Promise<void> {
  const paths = await withEventWrite(
    db,
    ctx,
    async (tx) => {
      const [event] = await tx.select().from(events).where(eq(events.id, ctx.eventId));
      if (!event) throw new DomainError("not_found", "event not found");
      if (!sameName(event.name, confirmName)) {
        throw new DomainError("invalid_input", "confirmation does not match", {
          reason: "name_mismatch",
        });
      }
      await tx.update(events).set({ status: "archived" }).where(eq(events.id, ctx.eventId));
      const rows = await tx
        .select({ path: attachments.storagePath })
        .from(attachments)
        .where(and(eq(attachments.eventId, ctx.eventId), isNull(attachments.purgedAt)));
      // No log entry: the log is about to be deleted with the event.
      return { result: rows.map((row) => row.path), log: [] };
    },
    { allowClosed: true },
  );
  await storage.remove(paths);
  // Rows that reference families go first; the event's cascade then removes the rest.
  await db.transaction(async (tx) => {
    await boundTransaction(tx);
    await tx.delete(payments).where(eq(payments.eventId, ctx.eventId));
    await tx.delete(expenses).where(eq(expenses.eventId, ctx.eventId));
    await tx.delete(events).where(eq(events.id, ctx.eventId));
  });
}
