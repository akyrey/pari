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

const createEventSchema = eventInputSchema.extend({ family: familyInputSchema });

export async function createEventAction(input: unknown): Promise<ActionResult<{ token: string }>> {
  return runAction(async () => {
    const parsed = createEventSchema.parse(input);
    const { token } = await createEvent(await getDb(), parsed);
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
