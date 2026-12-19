import "server-only";
import { and, asc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import {
  expenseExtras,
  expenseItems,
  expensePayers,
  expenses,
  expenseShares,
  itemAssignments,
} from "@/db/schema";
import { toEngineExpense, type ExpenseInput } from "@/lib/expenses/input";
import { computeShares } from "@/lib/money/shares";
import { validatePayers } from "@/lib/money/payers";
import type { Expense } from "@/lib/money/types";
import { assertLifetimeCapacity } from "../events/lifetime";
import { DomainError } from "../errors";
import { isUuid, listParticipants } from "../events/repository";
import {
  diffFields,
  withEventWrite,
  type Executor,
  type Transaction,
  type WriteContext,
} from "../events/write";

export const MAX_EXPENSES_PER_EVENT = 500;

export interface ExpenseRecord {
  readonly expense: Expense;
  readonly date: string;
  readonly version: number;
  readonly createdBy: string | null;
  readonly createdAt: Date;
  readonly deletedAt: Date | null;
}

/** Validates input against the event's families with the money engine; returns the engine view. */
async function validate(
  tx: Transaction,
  eventId: string,
  input: ExpenseInput,
): Promise<{ expense: Expense; participantIds: ReadonlySet<string> }> {
  const participants = await listParticipants(tx, eventId);
  const expense = toEngineExpense(input, "draft");
  validatePayers(expense.totalCents, expense.payers, participants);
  computeShares(expense, participants);
  return { expense, participantIds: new Set(participants.map((p) => p.id)) };
}

async function writeDetails(
  tx: Transaction,
  expenseId: string,
  input: ExpenseInput,
): Promise<void> {
  await tx.insert(expensePayers).values(input.payers.map((p) => ({ expenseId, ...p })));
  if (input.splitMode === "equal") {
    await tx
      .insert(expenseShares)
      .values(
        input.included.map((participantId) => ({ expenseId, participantId, amountCents: null })),
      );
  }
  if (input.splitMode === "exact" && input.shares.length > 0) {
    await tx.insert(expenseShares).values(input.shares.map((s) => ({ expenseId, ...s })));
  }
  if (input.splitMode === "itemized") {
    for (const [sortOrder, item] of input.items.entries()) {
      const [row] = await tx
        .insert(expenseItems)
        .values({
          expenseId,
          label: item.label,
          quantity: item.quantity,
          unitPriceCents: item.unitPriceCents,
          sortOrder,
        })
        .returning({ id: expenseItems.id });
      await tx
        .insert(itemAssignments)
        .values(item.assignees.map((participantId) => ({ itemId: row!.id, participantId })));
    }
    if (input.extras.length > 0) {
      await tx
        .insert(expenseExtras)
        .values(input.extras.map((extra, sortOrder) => ({ expenseId, ...extra, sortOrder })));
    }
  }
}

async function clearDetails(tx: Transaction, expenseId: string): Promise<void> {
  await tx.delete(expensePayers).where(eq(expensePayers.expenseId, expenseId));
  await tx.delete(expenseShares).where(eq(expenseShares.expenseId, expenseId));
  await tx.delete(expenseItems).where(eq(expenseItems.expenseId, expenseId));
  await tx.delete(expenseExtras).where(eq(expenseExtras.expenseId, expenseId));
}

const columns = (input: ExpenseInput, totalCents: number) => ({
  title: input.title,
  date: input.date,
  totalCents,
  splitMode: input.splitMode,
  equalBasis: input.splitMode === "equal" ? input.basis : null,
});

/** Must run under the event lock taken by withEventWrite so the count cannot be raced. */
async function assertBelowExpenseLimit(tx: Transaction, eventId: string): Promise<void> {
  const [{ count } = { count: 0 }] = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(expenses)
    .where(and(eq(expenses.eventId, eventId), isNull(expenses.deletedAt)));
  if (count >= MAX_EXPENSES_PER_EVENT) {
    throw new DomainError("limit_reached", "too many expenses", {
      limit: MAX_EXPENSES_PER_EVENT,
    });
  }
}

export async function createExpense(
  db: Database,
  ctx: WriteContext,
  input: ExpenseInput,
): Promise<{ id: string }> {
  return withEventWrite(db, ctx, async (tx) => {
    await assertBelowExpenseLimit(tx, ctx.eventId);
    await assertLifetimeCapacity(tx, "expenses", ctx.eventId);
    const { expense: engine, participantIds } = await validate(tx, ctx.eventId, input);
    const createdBy =
      ctx.actorParticipantId && isUuid(ctx.actorParticipantId) ? ctx.actorParticipantId : null;
    const [row] = await tx
      .insert(expenses)
      .values({
        eventId: ctx.eventId,
        ...columns(input, engine.totalCents),
        createdBy: createdBy && participantIds.has(createdBy) ? createdBy : null,
      })
      .returning({ id: expenses.id });
    await writeDetails(tx, row!.id, input);
    return {
      result: { id: row!.id },
      log: [
        {
          action: "create",
          entityType: "expense",
          entityId: row!.id,
          diff: { title: input.title, totalCents: engine.totalCents },
        },
      ],
    };
  });
}

async function lockExpense(tx: Transaction, eventId: string, id: string) {
  if (!isUuid(id)) throw new DomainError("not_found", "expense not found");
  const [row] = await tx
    .select()
    .from(expenses)
    .where(and(eq(expenses.id, id), eq(expenses.eventId, eventId)))
    .for("update");
  if (!row) throw new DomainError("not_found", "expense not found");
  return row;
}

export async function updateExpense(
  db: Database,
  ctx: WriteContext,
  id: string,
  expectedVersion: number,
  input: ExpenseInput,
): Promise<{ version: number }> {
  return withEventWrite(db, ctx, async (tx) => {
    const current = await lockExpense(tx, ctx.eventId, id);
    if (current.deletedAt) throw new DomainError("not_found", "expense was deleted");
    if (current.version !== expectedVersion) {
      throw new DomainError("conflict", "expense changed meanwhile", {
        currentVersion: current.version,
      });
    }
    const { expense: engine } = await validate(tx, ctx.eventId, input);
    const next = columns(input, engine.totalCents);
    const version = current.version + 1;
    await tx
      .update(expenses)
      .set({ ...next, version, updatedAt: sql`now()` })
      .where(eq(expenses.id, id));
    await clearDetails(tx, id);
    await writeDetails(tx, id, input);
    const diff = diffFields(
      {
        title: current.title,
        date: current.date,
        totalCents: current.totalCents,
        splitMode: current.splitMode,
      },
      {
        title: next.title,
        date: next.date,
        totalCents: next.totalCents,
        splitMode: next.splitMode,
      },
    );
    return {
      result: { version },
      log: [{ action: "update", entityType: "expense", entityId: id, diff }],
    };
  });
}

async function setDeleted(
  db: Database,
  ctx: WriteContext,
  id: string,
  deleted: boolean,
): Promise<void> {
  await withEventWrite(db, ctx, async (tx) => {
    const current = await lockExpense(tx, ctx.eventId, id);
    if (Boolean(current.deletedAt) === deleted) return { result: undefined, log: [] };
    if (!deleted) await assertBelowExpenseLimit(tx, ctx.eventId);
    await tx
      .update(expenses)
      .set({ deletedAt: deleted ? sql`now()` : null, version: current.version + 1 })
      .where(eq(expenses.id, id));
    return {
      result: undefined,
      log: [
        {
          action: deleted ? "delete" : "restore",
          entityType: "expense",
          entityId: id,
          diff: { title: current.title },
        },
      ],
    };
  });
}

export const deleteExpense = (db: Database, ctx: WriteContext, id: string) =>
  setDeleted(db, ctx, id, true);
export const restoreExpense = (db: Database, ctx: WriteContext, id: string) =>
  setDeleted(db, ctx, id, false);

type ExpenseRow = typeof expenses.$inferSelect;

/** Loads expenses with all their details in a fixed number of queries (no N+1). */
async function hydrate(db: Executor, rows: readonly ExpenseRow[]): Promise<ExpenseRecord[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [payers, shares, items, extras] = await Promise.all([
    db.select().from(expensePayers).where(inArray(expensePayers.expenseId, ids)),
    db.select().from(expenseShares).where(inArray(expenseShares.expenseId, ids)),
    db
      .select()
      .from(expenseItems)
      .where(inArray(expenseItems.expenseId, ids))
      .orderBy(asc(expenseItems.sortOrder)),
    db
      .select()
      .from(expenseExtras)
      .where(inArray(expenseExtras.expenseId, ids))
      .orderBy(asc(expenseExtras.sortOrder)),
  ]);
  const itemIds = items.map((i) => i.id);
  const assignments = itemIds.length
    ? await db.select().from(itemAssignments).where(inArray(itemAssignments.itemId, itemIds))
    : [];
  const by = <T, K>(list: readonly T[], key: (x: T) => K) => {
    const map = new Map<K, T[]>();
    for (const x of list) map.set(key(x), [...(map.get(key(x)) ?? []), x]);
    return map;
  };
  const payersBy = by(payers, (p) => p.expenseId);
  const sharesBy = by(shares, (s) => s.expenseId);
  const itemsBy = by(items, (i) => i.expenseId);
  const extrasBy = by(extras, (x) => x.expenseId);
  const assigneesBy = by(assignments, (a) => a.itemId);

  return rows.map((row) => {
    const common = {
      id: row.id,
      title: row.title,
      totalCents: row.totalCents,
      payers: (payersBy.get(row.id) ?? []).map((p) => ({
        participantId: p.participantId,
        amountCents: p.amountCents,
      })),
      deletedAt: row.deletedAt,
    };
    const rowShares = sharesBy.get(row.id) ?? [];
    let expense: Expense;
    if (row.splitMode === "equal") {
      expense = {
        ...common,
        splitMode: "equal",
        basis: row.equalBasis ?? "per_family",
        included: rowShares.map((s) => s.participantId),
      };
    } else if (row.splitMode === "exact") {
      expense = {
        ...common,
        splitMode: "exact",
        shares: rowShares.map((s) => ({
          participantId: s.participantId,
          amountCents: s.amountCents ?? 0,
        })),
      };
    } else {
      expense = {
        ...common,
        splitMode: "itemized",
        items: (itemsBy.get(row.id) ?? []).map((i) => ({
          id: i.id,
          label: i.label,
          quantity: i.quantity,
          unitPriceCents: i.unitPriceCents,
          assignees: (assigneesBy.get(i.id) ?? []).map((a) => a.participantId),
        })),
        extras: (extrasBy.get(row.id) ?? []).map((x) => ({
          id: x.id,
          label: x.label,
          amountCents: x.amountCents,
          distribution: x.distribution,
        })),
      };
    }
    return {
      expense,
      date: row.date,
      version: row.version,
      createdBy: row.createdBy,
      createdAt: row.createdAt,
      deletedAt: row.deletedAt,
    };
  });
}

export async function listExpenses(
  db: Executor,
  eventId: string,
  { includeDeleted = false }: { readonly includeDeleted?: boolean } = {},
): Promise<ExpenseRecord[]> {
  const rows = await db
    .select()
    .from(expenses)
    .where(
      and(eq(expenses.eventId, eventId), includeDeleted ? undefined : isNull(expenses.deletedAt)),
    )
    .orderBy(asc(expenses.date), asc(expenses.createdAt), asc(expenses.id));
  return hydrate(db, rows);
}

export async function getExpense(
  db: Executor,
  eventId: string,
  id: string,
): Promise<ExpenseRecord | null> {
  if (!isUuid(id)) return null;
  const rows = await db
    .select()
    .from(expenses)
    .where(and(eq(expenses.id, id), eq(expenses.eventId, eventId)));
  const [record] = await hydrate(db, rows);
  return record ?? null;
}

/** Ids of deleted expenses that can still be restored from the activity log. */
export async function listDeletedExpenseIds(db: Executor, eventId: string): Promise<Set<string>> {
  const rows = await db
    .select({ id: expenses.id })
    .from(expenses)
    .where(and(eq(expenses.eventId, eventId), isNotNull(expenses.deletedAt)));
  return new Set(rows.map((r) => r.id));
}
