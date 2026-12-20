import "server-only";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { events, payments } from "@/db/schema";
import { MAX_CENTS } from "@/lib/money/cents";
import { computeBalances } from "@/lib/money/balances";
import { settle } from "@/lib/money/settle";
import type { Balances, Payment, Transfer } from "@/lib/money/types";
import { DomainError } from "../errors";
import { isUuid, listParticipants, type ParticipantView } from "../events/repository";
import {
  withEventWrite,
  type Executor,
  type Transaction,
  type WriteContext,
  type WriteOutcome,
} from "../events/write";
import { listExpenses, type ExpenseRecord } from "../expenses/repository";
import { assertLifetimeCapacity } from "../events/lifetime";

export const paymentInputSchema = z
  .object({
    fromParticipantId: z.uuid(),
    toParticipantId: z.uuid(),
    amountCents: z.number().int().positive().max(MAX_CENTS),
  })
  .refine((p) => p.fromParticipantId !== p.toParticipantId, {
    message: "same_family",
    path: ["toParticipantId"],
  });

export type PaymentInput = z.input<typeof paymentInputSchema>;

export interface PaymentRecord extends Payment {
  readonly createdAt: Date;
}

export interface Settlement {
  readonly participants: readonly ParticipantView[];
  readonly expenses: readonly ExpenseRecord[];
  readonly payments: readonly PaymentRecord[];
  readonly balances: Balances;
  readonly plan: readonly Transfer[];
  readonly hasExpenses: boolean;
}

export async function listPayments(db: Executor, eventId: string): Promise<PaymentRecord[]> {
  const rows = await db
    .select({
      id: payments.id,
      fromParticipantId: payments.fromParticipant,
      toParticipantId: payments.toParticipant,
      amountCents: payments.amountCents,
      createdAt: payments.createdAt,
    })
    .from(payments)
    .where(and(eq(payments.eventId, eventId), isNull(payments.deletedAt)))
    .orderBy(asc(payments.createdAt), asc(payments.id));
  return rows;
}

/** Balances (§5.4) and the greedy settlement plan (§6.3) from active expenses and payments. */
export async function getSettlement(db: Executor, eventId: string): Promise<Settlement> {
  const [participants, expenses, paymentRows] = await Promise.all([
    listParticipants(db, eventId),
    listExpenses(db, eventId),
    listPayments(db, eventId),
  ]);
  const balances = computeBalances(
    expenses.map((record) => record.expense),
    paymentRows,
    participants,
  );
  return {
    participants,
    expenses,
    payments: paymentRows,
    balances,
    plan: settle(balances),
    hasExpenses: expenses.length > 0,
  };
}

const isPlanned = (plan: readonly Transfer[], input: Transfer) =>
  plan.some(
    (t) =>
      t.fromParticipantId === input.fromParticipantId &&
      t.toParticipantId === input.toParticipantId &&
      t.amountCents === input.amountCents,
  );

/** Marks the event settled (with its own log entry) once every balance is zero (§5.1). */
export async function settleIfBalanced(tx: Transaction, eventId: string): Promise<boolean> {
  const { plan, hasExpenses } = await getSettlement(tx, eventId);
  if (!hasExpenses || plan.length > 0) return false;
  await tx.update(events).set({ status: "settled" }).where(eq(events.id, eventId));
  return true;
}

/**
 * "Pagato": records a transfer from the current plan. A transfer that is no longer in the
 * plan (someone else ticked it, or expenses changed) is a conflict, so double taps cannot
 * create phantom refunds.
 */
export async function recordPayment(
  db: Database,
  ctx: WriteContext,
  raw: PaymentInput,
): Promise<{ id: string; settled: boolean }> {
  const input = paymentInputSchema.parse(raw);
  return withEventWrite(db, ctx, async (tx) => {
    const { plan } = await getSettlement(tx, ctx.eventId);
    if (!isPlanned(plan, input)) {
      throw new DomainError("conflict", "the transfer is no longer in the plan");
    }
    return insertPayment(tx, ctx, input);
  });
}

/**
 * "Registra un pagamento": money that changed hands outside the plan (an advance, a partial
 * payment, a cash refund). Any amount between two live families of the event; balances and
 * the plan account for it like any other payment.
 */
export async function recordManualPayment(
  db: Database,
  ctx: WriteContext,
  raw: PaymentInput,
): Promise<{ id: string; settled: boolean }> {
  const input = paymentInputSchema.parse(raw);
  return withEventWrite(db, ctx, async (tx) => {
    const live = new Set((await listParticipants(tx, ctx.eventId)).map((p) => p.id));
    if (!live.has(input.fromParticipantId) || !live.has(input.toParticipantId)) {
      throw new DomainError("not_found", "family not found in this event");
    }
    return insertPayment(tx, ctx, input, live);
  });
}

async function insertPayment(
  tx: Transaction,
  ctx: WriteContext,
  input: z.output<typeof paymentInputSchema>,
  /** Live family ids, when the caller already loaded them. */
  live?: ReadonlySet<string>,
): Promise<WriteOutcome<{ id: string; settled: boolean }>> {
  await assertLifetimeCapacity(tx, "payments", ctx.eventId);
  const createdBy =
    ctx.actorParticipantId && isUuid(ctx.actorParticipantId) ? ctx.actorParticipantId : null;
  const [row] = await tx
    .insert(payments)
    .values({
      eventId: ctx.eventId,
      fromParticipant: input.fromParticipantId,
      toParticipant: input.toParticipantId,
      amountCents: input.amountCents,
      createdBy:
        createdBy && (live ? live.has(createdBy) : await isLive(tx, ctx.eventId, createdBy))
          ? createdBy
          : null,
    })
    .returning({ id: payments.id });
  if (!row) throw new Error("payment insert returned no row");
  const id = row.id;
  const settled = await settleIfBalanced(tx, ctx.eventId);
  return {
    result: { id, settled },
    log: [
      { action: "create", entityType: "payment", entityId: id, diff: { ...input } },
      ...(settled
        ? [
            {
              action: "update" as const,
              entityType: "event" as const,
              entityId: ctx.eventId,
              diff: { status: ["open", "settled"] },
            },
          ]
        : []),
    ],
  };
}

async function isLive(tx: Transaction, eventId: string, participantId: string) {
  return (await listParticipants(tx, eventId)).some((p) => p.id === participantId);
}

/** Unticking "Pagato" soft-deletes the payment; the plan recomputes. */
export async function removePayment(db: Database, ctx: WriteContext, id: string): Promise<void> {
  if (!isUuid(id)) throw new DomainError("not_found", "payment not found");
  await withEventWrite(db, ctx, async (tx) => {
    const [current] = await tx
      .select({ amountCents: payments.amountCents })
      .from(payments)
      .where(
        and(eq(payments.id, id), eq(payments.eventId, ctx.eventId), isNull(payments.deletedAt)),
      )
      .for("update");
    if (!current) throw new DomainError("not_found", "payment not found");
    await tx
      .update(payments)
      .set({ deletedAt: sql`now()` })
      .where(and(eq(payments.id, id), eq(payments.eventId, ctx.eventId)));
    return {
      result: undefined,
      log: [{ action: "delete", entityType: "payment", entityId: id, diff: { ...current } }],
    };
  });
}

/** "Riapri": a settled event becomes editable again. Archived events are handled separately. */
export async function reopenEvent(db: Database, ctx: WriteContext): Promise<void> {
  await withEventWrite(
    db,
    ctx,
    async (tx) => {
      const [event] = await tx
        .select({ status: events.status })
        .from(events)
        .where(eq(events.id, ctx.eventId));
      if (event?.status === "open") return { result: undefined, log: [] };
      if (event?.status !== "settled") {
        throw new DomainError("conflict", "only a settled event can be reopened");
      }
      await tx.update(events).set({ status: "open" }).where(eq(events.id, ctx.eventId));
      return {
        result: undefined,
        log: [
          {
            action: "update",
            entityType: "event",
            entityId: ctx.eventId,
            diff: { status: ["settled", "open"] },
          },
        ],
      };
    },
    { allowClosed: true },
  );
}
