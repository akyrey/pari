"use server";

import { z } from "zod";
import { expenseInputSchema } from "@/lib/expenses/input";
import { runAction, type ActionResult } from "@/server/action-result";
import { getDb } from "@/server/db";
import { actorFrom, requireEvent } from "@/server/events/context";
import {
  createExpense,
  deleteExpense,
  restoreExpense,
  updateExpense,
} from "@/server/expenses/repository";

const expenseId = z.uuid();
const version = z.number().int().positive();

async function context(token: string, actor: unknown) {
  const event = await requireEvent(token);
  return { db: await getDb(), ctx: { eventId: event.id, actorParticipantId: actorFrom(actor) } };
}

export async function createExpenseAction(
  token: string,
  actor: unknown,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const { db, ctx } = await context(token, actor);
    return createExpense(db, ctx, expenseInputSchema.parse(input));
  });
}

export async function updateExpenseAction(
  token: string,
  actor: unknown,
  id: unknown,
  expectedVersion: unknown,
  input: unknown,
): Promise<ActionResult<{ version: number }>> {
  return runAction(async () => {
    const { db, ctx } = await context(token, actor);
    return updateExpense(
      db,
      ctx,
      expenseId.parse(id),
      version.parse(expectedVersion),
      expenseInputSchema.parse(input),
    );
  });
}

export async function deleteExpenseAction(
  token: string,
  actor: unknown,
  id: unknown,
): Promise<ActionResult> {
  return runAction(async () => {
    const { db, ctx } = await context(token, actor);
    await deleteExpense(db, ctx, expenseId.parse(id));
    return undefined;
  });
}

export async function restoreExpenseAction(
  token: string,
  actor: unknown,
  id: unknown,
): Promise<ActionResult> {
  return runAction(async () => {
    const { db, ctx } = await context(token, actor);
    await restoreExpense(db, ctx, expenseId.parse(id));
    return undefined;
  });
}
