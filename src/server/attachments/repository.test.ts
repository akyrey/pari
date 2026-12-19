import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { DatabaseHandle } from "@/db/client";
import { attachments, events, expenses } from "@/db/schema";
import { createTestDatabase } from "@/test/db";
import { createMemoryStorage } from "@/test/memory-storage";
import { createEvent, listActivity } from "../events/repository";
import { createExpense, deleteExpense } from "../expenses/repository";
import {
  ATTACHMENT_LIMITS,
  confirmUpload,
  countAttachments,
  deleteAttachment,
  listAttachments,
  purgeAttachments,
  requestUpload,
  withReadUrls,
} from "./repository";

let handle: DatabaseHandle;
beforeAll(async () => {
  handle = await createTestDatabase();
});
afterAll(async () => {
  await handle.close();
});

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);
const PDF = new TextEncoder().encode("%PDF-1.7 hello");

async function setup() {
  const { eventId, participantId } = await createEvent(handle.db, {
    name: "Cena",
    date: "2026-12-14",
    family: { name: "Rossi", weight: 2, satispayId: null },
  });
  const ctx = { eventId, actorParticipantId: participantId };
  const { id: expenseId } = await createExpense(handle.db, ctx, {
    title: "Spesa",
    date: "2026-12-14",
    payers: [{ participantId, amountCents: 1000 }],
    splitMode: "equal",
    totalCents: 1000,
    basis: "per_family",
    included: [participantId],
  });
  const storage = createMemoryStorage();
  return { ctx, eventId, expenseId, storage };
}

type Setup = Awaited<ReturnType<typeof setup>>;

async function upload(s: Setup, bytes: Uint8Array, mime: "image/jpeg" | "application/pdf") {
  const { attachmentId, upload: target } = await requestUpload(handle.db, s.storage.driver, s.ctx, {
    expenseId: s.expenseId,
    mime,
    sizeBytes: bytes.length,
  });
  s.storage.objects.set(target.url.replace("memory://", ""), bytes);
  return attachmentId;
}

const revision = async (eventId: string) =>
  (await handle.db.select().from(events).where(eq(events.id, eventId)))[0]?.revision;

describe("attachments repository", () => {
  it("signs an upload without touching the revision, then confirms and logs it", async () => {
    const s = await setup();
    const before = await revision(s.eventId);
    const id = await upload(s, JPEG, "image/jpeg");
    expect(await revision(s.eventId)).toBe(before);
    expect(await listAttachments(handle.db, s.eventId)).toEqual([]);

    await confirmUpload(handle.db, s.storage.driver, s.ctx, id);
    const listed = await listAttachments(handle.db, s.eventId);
    expect(listed).toEqual([
      expect.objectContaining({ id, expenseId: s.expenseId, mime: "image/jpeg", sizeBytes: 12 }),
    ]);
    expect(await revision(s.eventId)).toBe((before ?? 0) + 1);
    const log = await listActivity(handle.db, s.eventId);
    expect(log[0]).toMatchObject({ action: "create", entityType: "attachment", entityId: id });
  });

  it("rejects files whose bytes do not match the declared type and removes them", async () => {
    const s = await setup();
    const id = await upload(s, PDF, "image/jpeg");
    await expect(confirmUpload(handle.db, s.storage.driver, s.ctx, id)).rejects.toMatchObject({
      code: "invalid_input",
    });
    expect(s.storage.objects.size).toBe(0);
    expect(await handle.db.select().from(attachments).where(eq(attachments.id, id))).toEqual([]);
  });

  it("rejects a missing upload, more bytes than declared and a second confirm", async () => {
    const s = await setup();
    const { attachmentId } = await requestUpload(handle.db, s.storage.driver, s.ctx, {
      expenseId: s.expenseId,
      mime: "application/pdf",
      sizeBytes: PDF.length,
    });
    await expect(
      confirmUpload(handle.db, s.storage.driver, s.ctx, attachmentId),
    ).rejects.toMatchObject({ code: "invalid_input" });

    // Declares 12 bytes (counted against the quota), then uploads more.
    const id = await upload(s, JPEG, "image/jpeg");
    const path = [...s.storage.objects.keys()][0] ?? "";
    s.storage.objects.set(path, new Uint8Array([...JPEG, 0, 0]));
    await expect(confirmUpload(handle.db, s.storage.driver, s.ctx, id)).rejects.toMatchObject({
      code: "invalid_input",
    });
    expect(s.storage.objects.has(path)).toBe(false);

    const ok = await upload(s, PDF, "application/pdf");
    await confirmUpload(handle.db, s.storage.driver, s.ctx, ok);
    await expect(confirmUpload(handle.db, s.storage.driver, s.ctx, ok)).rejects.toMatchObject({
      code: "not_found",
    });
  });

  it("rejects a stored content type that differs from the declared one", async () => {
    const s = await setup();
    const id = await upload(s, PDF, "application/pdf");
    const path = [...s.storage.objects.keys()][0] ?? "";
    s.storage.types.set(path, "text/html");
    await expect(confirmUpload(handle.db, s.storage.driver, s.ctx, id)).rejects.toMatchObject({
      code: "invalid_input",
    });
    const ok = await upload(s, PDF, "application/pdf");
    s.storage.types.set([...s.storage.objects.keys()][0] ?? "", "application/pdf; charset=x");
    await expect(confirmUpload(handle.db, s.storage.driver, s.ctx, ok)).resolves.toBeUndefined();
  });

  it("refuses to confirm expired reservations or uploads for deleted expenses", async () => {
    const s = await setup();
    const stale = await upload(s, JPEG, "image/jpeg");
    await handle.db
      .update(attachments)
      .set({ createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) })
      .where(eq(attachments.id, stale));
    await expect(confirmUpload(handle.db, s.storage.driver, s.ctx, stale)).rejects.toMatchObject({
      code: "not_found",
    });
    await handle.db.delete(attachments).where(eq(attachments.id, stale)); // keep purge test exact
    const orphan = await upload(s, JPEG, "image/jpeg");
    await deleteExpense(handle.db, s.ctx, s.expenseId);
    await expect(confirmUpload(handle.db, s.storage.driver, s.ctx, orphan)).rejects.toMatchObject({
      code: "not_found",
    });
  });

  it("counts visible attachments per expense", async () => {
    const s = await setup();
    for (const bytes of [JPEG, JPEG]) {
      await confirmUpload(handle.db, s.storage.driver, s.ctx, await upload(s, bytes, "image/jpeg"));
    }
    await upload(s, JPEG, "image/jpeg"); // pending: not counted
    expect(await countAttachments(handle.db, s.eventId)).toEqual(new Map([[s.expenseId, 2]]));
  });

  it("validates type and size up front", async () => {
    const s = await setup();
    const request = (mime: string, sizeBytes: number, expenseId = s.expenseId) =>
      requestUpload(handle.db, s.storage.driver, s.ctx, { expenseId, mime, sizeBytes } as never);
    await expect(request("image/png", 10)).rejects.toMatchObject({ code: "invalid_input" });
    await expect(request("application/pdf", 5 * 1024 * 1024 + 1)).rejects.toMatchObject({
      code: "invalid_input",
    });
    await expect(request("image/jpeg", 0)).rejects.toMatchObject({ code: "invalid_input" });
    await expect(
      request("image/jpeg", 10, "33333333-3333-4333-8333-333333333333"),
    ).rejects.toMatchObject({ code: "not_found" });
  });

  it("enforces the per-expense count, counting recent pending uploads", async () => {
    const s = await setup();
    for (let i = 0; i < ATTACHMENT_LIMITS.perExpense; i += 1) await upload(s, JPEG, "image/jpeg");
    await expect(upload(s, JPEG, "image/jpeg")).rejects.toMatchObject({ code: "limit_reached" });
  });

  it("enforces the per-event byte quota", async () => {
    const s = await setup();
    await handle.db.insert(attachments).values({
      eventId: s.eventId,
      expenseId: s.expenseId,
      storagePath: `events/${s.eventId}/44444444-4444-4444-8444-444444444444`,
      mime: "application/pdf",
      sizeBytes: ATTACHMENT_LIMITS.perEventBytes - 10,
      status: "ready",
    });
    await expect(upload(s, JPEG, "image/jpeg")).rejects.toMatchObject({ code: "limit_reached" });
  });

  it("refuses uploads for deleted expenses and closed events", async () => {
    const s = await setup();
    await deleteExpense(handle.db, s.ctx, s.expenseId);
    await expect(upload(s, JPEG, "image/jpeg")).rejects.toMatchObject({ code: "not_found" });
    const t = await setup();
    await handle.db.update(events).set({ status: "settled" }).where(eq(events.id, t.eventId));
    await expect(upload(t, JPEG, "image/jpeg")).rejects.toMatchObject({ code: "event_readonly" });
  });

  it("soft-deletes an attachment with a log entry and hides it", async () => {
    const s = await setup();
    const id = await upload(s, JPEG, "image/jpeg");
    await confirmUpload(handle.db, s.storage.driver, s.ctx, id);
    await deleteAttachment(handle.db, s.ctx, id);
    expect(await listAttachments(handle.db, s.eventId)).toEqual([]);
    expect((await listActivity(handle.db, s.eventId))[0]).toMatchObject({
      action: "delete",
      entityType: "attachment",
    });
    await expect(deleteAttachment(handle.db, s.ctx, id)).rejects.toMatchObject({
      code: "not_found",
    });
  });

  it("purges files 30 days after deletion and stale pending uploads", async () => {
    const s = await setup();
    const kept = await upload(s, JPEG, "image/jpeg");
    await confirmUpload(handle.db, s.storage.driver, s.ctx, kept);
    const deleted = await upload(s, JPEG, "image/jpeg");
    await confirmUpload(handle.db, s.storage.driver, s.ctx, deleted);
    await deleteAttachment(handle.db, s.ctx, deleted);
    const pending = await upload(s, JPEG, "image/jpeg");

    const t = await setup();
    const viaExpense = await upload(t, PDF, "application/pdf");
    await confirmUpload(handle.db, t.storage.driver, t.ctx, viaExpense);
    await deleteExpense(handle.db, t.ctx, t.expenseId);

    const day = 24 * 60 * 60 * 1000;
    expect(await purgeAttachments(handle.db, s.storage.driver, new Date())).toBe(0);
    const later = new Date(Date.now() + 31 * day);
    // Both setups share the DB; give the second setup's objects to the first fake.
    t.storage.objects.forEach((bytes, path) => s.storage.objects.set(path, bytes));
    // Other tests share this database, so only a lower bound is stable here.
    expect(await purgeAttachments(handle.db, s.storage.driver, later)).toBeGreaterThanOrEqual(3);
    expect(await purgeAttachments(handle.db, s.storage.driver, later)).toBe(0);

    const remaining = [...s.storage.objects.keys()];
    expect(remaining).toHaveLength(1);
    expect(await listAttachments(handle.db, s.eventId)).toEqual([
      expect.objectContaining({ id: kept }),
    ]);
    const rows = await handle.db.select().from(attachments).where(eq(attachments.id, pending));
    expect(rows).toEqual([]);
    const [expenseRow] = await handle.db
      .select()
      .from(expenses)
      .where(eq(expenses.id, t.expenseId));
    expect(expenseRow?.deletedAt).not.toBeNull();
  });

  it("filters by expense and attaches signed read URLs", async () => {
    const s = await setup();
    const id = await upload(s, JPEG, "image/jpeg");
    await confirmUpload(handle.db, s.storage.driver, s.ctx, id);
    const other = "55555555-5555-4555-8555-555555555555";
    expect(await listAttachments(handle.db, s.eventId, other)).toEqual([]);
    const views = await listAttachments(handle.db, s.eventId, s.expenseId);
    const items = await withReadUrls(s.storage.driver, views);
    expect(items).toEqual([
      { id, expenseId: s.expenseId, mime: "image/jpeg", sizeBytes: 12, url: expect.any(String) },
    ]);
    expect(items[0]).not.toHaveProperty("storagePath");
    expect(await withReadUrls(s.storage.driver, [])).toEqual([]);
  });
});
