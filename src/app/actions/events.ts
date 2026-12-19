"use server";

import { z } from "zod";
import { runAction, type ActionResult } from "@/server/action-result";
import { getDb } from "@/server/db";
import { actorFrom, requireEvent } from "@/server/events/context";
import {
  addParticipant,
  createEvent,
  isUuid,
  removeParticipant,
  updateEvent,
  updateParticipant,
} from "@/server/events/repository";
import { eventInputSchema, familyInputSchema } from "@/server/events/schemas";
import { DomainError } from "@/server/errors";
import { consumeLimits } from "@/server/request-guard";
import { archiveEvent, deleteEventPermanently, unarchiveEvent } from "@/server/events/lifecycle";
import { getStorage } from "@/server/storage";
import { clientAddress } from "@/server/client-address";
import { verifyTurnstile } from "@/server/turnstile";
import { env } from "@/lib/env";
import { headers } from "next/headers";

const createEventSchema = eventInputSchema.extend({ family: familyInputSchema });

/** Turnstile check on event creation (SPEC §8.1); off when no secret key is configured. */
async function assertHuman(captchaToken: unknown): Promise<void> {
  const secret = env().TURNSTILE_SECRET_KEY;
  if (!secret) return;
  const token = typeof captchaToken === "string" ? captchaToken : "";
  if (!(await verifyTurnstile(token, clientAddress(await headers()), secret))) {
    throw new DomainError("verification_failed", "turnstile rejected");
  }
}

export async function createEventAction(
  input: unknown,
  captchaToken: unknown = "",
): Promise<ActionResult<{ token: string }>> {
  return runAction(async () => {
    const parsed = createEventSchema.parse(input);
    const db = await getDb();
    await consumeLimits(db, ["create", "write"]);
    await assertHuman(captchaToken);
    const { token } = await createEvent(db, parsed);
    return { token };
  });
}

export async function updateEventAction(
  token: string,
  actor: unknown,
  input: unknown,
): Promise<ActionResult> {
  return runAction(async () => {
    const event = await requireEvent(token);
    await updateEvent(
      await getDb(),
      { eventId: event.id, actorParticipantId: actorFrom(actor) },
      eventInputSchema.parse(input),
    );
    return undefined;
  });
}

export async function addFamilyAction(
  token: string,
  actor: unknown,
  input: unknown,
  selfRegistration: unknown = false,
): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const event = await requireEvent(token);
    const { id } = await addParticipant(
      await getDb(),
      { eventId: event.id, actorParticipantId: actorFrom(actor) },
      familyInputSchema.parse(input),
      { selfRegistration: selfRegistration === true },
    );
    return { id };
  });
}

const participantId = z.string().refine(isUuid);

export async function updateFamilyAction(
  token: string,
  actor: unknown,
  id: unknown,
  input: unknown,
): Promise<ActionResult> {
  return runAction(async () => {
    const event = await requireEvent(token);
    if (!participantId.safeParse(id).success)
      throw new DomainError("not_found", "family not found");
    await updateParticipant(
      await getDb(),
      { eventId: event.id, actorParticipantId: actorFrom(actor) },
      id as string,
      familyInputSchema.parse(input),
    );
    return undefined;
  });
}

export async function removeFamilyAction(
  token: string,
  actor: unknown,
  id: unknown,
): Promise<ActionResult> {
  return runAction(async () => {
    const event = await requireEvent(token);
    if (!participantId.safeParse(id).success)
      throw new DomainError("not_found", "family not found");
    await removeParticipant(
      await getDb(),
      { eventId: event.id, actorParticipantId: actorFrom(actor) },
      id as string,
    );
    return undefined;
  });
}

export async function archiveEventAction(token: string, actor: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const event = await requireEvent(token);
    await archiveEvent(await getDb(), { eventId: event.id, actorParticipantId: actorFrom(actor) });
    return undefined;
  });
}

export async function unarchiveEventAction(token: string, actor: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const event = await requireEvent(token);
    await unarchiveEvent(await getDb(), {
      eventId: event.id,
      actorParticipantId: actorFrom(actor),
    });
    return undefined;
  });
}

const confirmNameSchema = z.string().max(200);

/** Permanent delete (SPEC §5.1): the caller must type the event's name. */
export async function deleteEventAction(
  token: string,
  actor: unknown,
  confirmName: unknown,
): Promise<ActionResult> {
  return runAction(async () => {
    const event = await requireEvent(token);
    await deleteEventPermanently(
      await getDb(),
      getStorage(),
      { eventId: event.id, actorParticipantId: actorFrom(actor) },
      confirmNameSchema.parse(confirmName),
    );
    return undefined;
  });
}
