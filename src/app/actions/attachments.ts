"use server";

import { z } from "zod";
import { runAction, type ActionResult } from "@/server/action-result";
import {
  confirmUpload,
  deleteAttachment,
  requestUpload,
  uploadRequestSchema,
} from "@/server/attachments/repository";
import { getDb } from "@/server/db";
import { actorFrom, requireEvent } from "@/server/events/context";
import { getStorage } from "@/server/storage";
import type { UploadTarget } from "@/server/storage/types";

const attachmentId = z.uuid();

async function context(token: unknown, actor: unknown, extraLimits: "upload"[] = []) {
  const event = await requireEvent(token, extraLimits);
  return { db: await getDb(), ctx: { eventId: event.id, actorParticipantId: actorFrom(actor) } };
}

/** Step 1: quota checks, then a short-lived URL the browser uploads the bytes to. */
export async function requestUploadAction(
  token: string,
  actor: unknown,
  input: unknown,
): Promise<ActionResult<{ attachmentId: string; upload: UploadTarget }>> {
  return runAction(async () => {
    const { db, ctx } = await context(token, actor, ["upload"]);
    return requestUpload(db, getStorage(), ctx, uploadRequestSchema.parse(input));
  });
}

/** Step 2: the server verifies the stored bytes and publishes the attachment. */
export async function confirmUploadAction(
  token: string,
  actor: unknown,
  id: unknown,
): Promise<ActionResult<void>> {
  return runAction(async () => {
    const { db, ctx } = await context(token, actor);
    await confirmUpload(db, getStorage(), ctx, attachmentId.parse(id));
  });
}

export async function deleteAttachmentAction(
  token: string,
  actor: unknown,
  id: unknown,
): Promise<ActionResult<void>> {
  return runAction(async () => {
    const { db, ctx } = await context(token, actor);
    await deleteAttachment(db, ctx, attachmentId.parse(id));
  });
}
