import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { DatabaseHandle } from "@/db/client";
import { attachments, events, expenses } from "@/db/schema";
import { createTestDatabase } from "@/test/db";
import { createMemoryStorage } from "@/test/memory-storage";
import { confirmUpload, requestUpload } from "../attachments/repository";
import { createExpense } from "../expenses/repository";
import { recordPayment } from "../settlement/repository";
import { addParticipant, createEvent, getEventSnapshot, listActivity } from "./repository";
import { archiveEvent, deleteEventPermanently, unarchiveEvent } from "./lifecycle";

let handle: DatabaseHandle;
beforeAll(async () => {
  handle = await createTestDatabase();
});
afterAll(async () => {
  await handle.close();
});

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

async function setup(name = "Gita al lago") {
  const { eventId, participantId: rossi } = await createEvent(handle.db, {
    name,
    date: "2026-12-20",
    family: { name: "Rossi", weight: 2, satispayId: null },
  });
  const ctx = { eventId, actorParticipantId: rossi };
  const { id: bianchi } = await addParticipant(handle.db, ctx, {
    name: "Bianchi",
    weight: 2,
    satispayId: null,
  });
  const { id: expenseId } = await createExpense(handle.db, ctx, {
    title: "Benzina",
    date: "2026-12-20",
    payers: [{ participantId: rossi, amountCents: 2000 }],
    splitMode: "equal",
    totalCents: 2000,
    basis: "per_family",
    included: [rossi, bianchi],
  });
  return { ctx, eventId, rossi, bianchi, expenseId };
}

const status = async (eventId: string) => (await getEventSnapshot(handle.db, eventId)).event.status;

describe("archive / unarchive", () => {
  it("archives an open event read-only and brings it back open", async () => {
    const { ctx, eventId } = await setup();
    await archiveEvent(handle.db, ctx);
    expect(await status(eventId)).toBe("archived");
    expect((await listActivity(handle.db, eventId))[0]).toMatchObject({
      entityType: "event",
      diff: { status: ["open", "archived"] },
    });
    await expect(
      createExpense(handle.db, ctx, {
        title: "x",
        date: "2026-12-20",
        payers: [{ participantId: ctx.actorParticipantId, amountCents: 100 }],
        splitMode: "equal",
        totalCents: 100,
        basis: "per_family",
        included: [ctx.actorParticipantId],
      }),
    ).rejects.toMatchObject({ code: "event_readonly" });
    await unarchiveEvent(handle.db, ctx);
    expect(await status(eventId)).toBe("open");
  });

  it("returns a settled event to settled, and is idempotent", async () => {
    const { ctx, eventId, rossi, bianchi } = await setup();
    await recordPayment(handle.db, ctx, {
      fromParticipantId: bianchi,
      toParticipantId: rossi,
      amountCents: 1000,
    });
    expect(await status(eventId)).toBe("settled");
    await archiveEvent(handle.db, ctx);
    await archiveEvent(handle.db, ctx);
    expect(await status(eventId)).toBe("archived");
    await unarchiveEvent(handle.db, ctx);
    await unarchiveEvent(handle.db, ctx);
    expect(await status(eventId)).toBe("settled");
  });
});

describe("deleteEventPermanently", () => {
  it("requires the event name, then removes stored files and every row", async () => {
    const { ctx, eventId, expenseId } = await setup("Cena di Natale");
    const storage = createMemoryStorage();
    const { attachmentId, upload } = await requestUpload(handle.db, storage.driver, ctx, {
      expenseId,
      mime: "image/jpeg",
      sizeBytes: JPEG.length,
    });
    storage.objects.set(upload.url.replace("memory://", ""), JPEG);
    await confirmUpload(handle.db, storage.driver, ctx, attachmentId);

    await expect(
      deleteEventPermanently(handle.db, storage.driver, ctx, "Cena"),
    ).rejects.toMatchObject({ code: "invalid_input" });
    expect(await status(eventId)).toBe("open");

    await deleteEventPermanently(handle.db, storage.driver, ctx, "  cena di natale ");
    expect(storage.objects.size).toBe(0);
    expect(await handle.db.select().from(events).where(eq(events.id, eventId))).toEqual([]);
    expect(await handle.db.select().from(expenses).where(eq(expenses.eventId, eventId))).toEqual(
      [],
    );
    expect(
      await handle.db.select().from(attachments).where(eq(attachments.eventId, eventId)),
    ).toEqual([]);
  });

  it("keeps the event when stored files cannot be removed", async () => {
    const { ctx, eventId } = await setup("Pranzo");
    const storage = createMemoryStorage();
    const failing = {
      ...storage.driver,
      remove: async () => Promise.reject(new Error("storage down")),
    };
    await handle.db.insert(attachments).values({
      eventId,
      expenseId: (await handle.db.select().from(expenses).where(eq(expenses.eventId, eventId)))[0]!
        .id,
      storagePath: `events/${eventId}/66666666-6666-4666-8666-666666666666`,
      mime: "image/jpeg",
      sizeBytes: 8,
      status: "ready",
    });
    await expect(deleteEventPermanently(handle.db, failing, ctx, "Pranzo")).rejects.toThrow(
      /storage down/,
    );
    // Still there (frozen as archived), so the delete can be retried without orphaning files.
    expect(await status(eventId)).toBe("archived");
    await deleteEventPermanently(handle.db, storage.driver, ctx, "Pranzo");
    expect(await handle.db.select().from(events).where(eq(events.id, eventId))).toEqual([]);
  });
});
