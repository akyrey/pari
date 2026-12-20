"use server";

import { z } from "zod";
import { runAction, type ActionResult } from "@/server/action-result";
import { getDb } from "@/server/db";
import { actorFrom, requireEvent } from "@/server/events/context";
import {
  paymentInputSchema,
  recordManualPayment,
  recordPayment,
  removePayment,
  reopenEvent,
} from "@/server/settlement/repository";

const paymentId = z.uuid();

async function context(token: string, actor: unknown) {
  const event = await requireEvent(token);
  return { db: await getDb(), ctx: { eventId: event.id, actorParticipantId: actorFrom(actor) } };
}

export async function recordPaymentAction(
  token: string,
  actor: unknown,
  input: unknown,
): Promise<ActionResult<{ id: string; settled: boolean }>> {
  return runAction(async () => {
    const { db, ctx } = await context(token, actor);
    return recordPayment(db, ctx, paymentInputSchema.parse(input));
  });
}

/** A payment outside the plan: an advance, a partial payment or a refund. */
export async function recordManualPaymentAction(
  token: string,
  actor: unknown,
  input: unknown,
): Promise<ActionResult<{ id: string; settled: boolean }>> {
  return runAction(async () => {
    const { db, ctx } = await context(token, actor);
    return recordManualPayment(db, ctx, paymentInputSchema.parse(input));
  });
}

export async function removePaymentAction(
  token: string,
  actor: unknown,
  id: unknown,
): Promise<ActionResult<void>> {
  return runAction(async () => {
    const { db, ctx } = await context(token, actor);
    await removePayment(db, ctx, paymentId.parse(id));
  });
}

export async function reopenEventAction(
  token: string,
  actor: unknown,
): Promise<ActionResult<void>> {
  return runAction(async () => {
    const { db, ctx } = await context(token, actor);
    await reopenEvent(db, ctx);
  });
}
