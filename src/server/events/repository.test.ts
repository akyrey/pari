import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DatabaseHandle } from "@/db/client";
import { createTestDatabase } from "@/test/db";
import { DomainError } from "../errors";
import {
  addParticipant,
  createEvent,
  findEventByToken,
  getEventSnapshot,
  snapshotOf,
  getRevision,
  listActivity,
  removeParticipant,
  updateEvent,
  updateParticipant,
} from "./repository";

let handle: DatabaseHandle;
beforeAll(async () => {
  handle = await createTestDatabase();
});
afterAll(async () => {
  await handle.close();
});

const newEvent = (name = "Cena da Mario") =>
  createEvent(handle.db, {
    name,
    date: "2026-12-14",
    family: { name: "Rossi", weight: 4, satispayId: "ROSSI-1234" },
  });

const expectDomainError = async (promise: Promise<unknown>, code: DomainError["code"]) => {
  await expect(promise).rejects.toBeInstanceOf(DomainError);
  await expect(promise).rejects.toMatchObject({ code });
};

describe("createEvent / findEventByToken", () => {
  it("creates an event with its first family and returns a secret token", async () => {
    const created = await newEvent();
    expect(created.token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    const event = await findEventByToken(handle.db, created.token);
    expect(event).toMatchObject({
      id: created.eventId,
      name: "Cena da Mario",
      date: "2026-12-14",
      status: "open",
    });

    const snapshot = await getEventSnapshot(handle.db, created.eventId);
    expect(snapshot.participants).toEqual([
      expect.objectContaining({
        id: created.participantId,
        name: "Rossi",
        weight: 4,
        satispayId: "ROSSI-1234",
      }),
    ]);
  });

  it("never stores the raw token", async () => {
    const created = await newEvent();
    const dump = JSON.stringify(await handle.db.query.events.findMany());
    expect(dump).not.toContain(created.token);
  });

  it("returns null for unknown or malformed tokens", async () => {
    expect(await findEventByToken(handle.db, "AAAAAAAAAAAAAAAAAAAAAA")).toBeNull();
    expect(await findEventByToken(handle.db, "short")).toBeNull();
  });

  it("logs the creation", async () => {
    const created = await newEvent();
    const activity = await listActivity(handle.db, created.eventId);
    expect(activity.map((a) => [a.action, a.entityType])).toEqual([
      ["create", "participant"],
      ["create", "event"],
    ]);
  });
});

describe("snapshotOf", () => {
  it("builds the page snapshot from a row already loaded, without the token hash", async () => {
    const created = await newEvent();
    const row = await findEventByToken(handle.db, created.token);
    const snapshot = await snapshotOf(handle.db, row!);
    expect(snapshot).toEqual(await getEventSnapshot(handle.db, created.eventId));
    expect(snapshot.event).not.toHaveProperty("tokenHash");
  });
});

describe("updateEvent", () => {
  it("renames the event, bumps the revision and logs a diff", async () => {
    const { eventId, participantId } = await newEvent();
    const before = await getRevision(handle.db, eventId);
    await updateEvent(
      handle.db,
      { eventId, actorParticipantId: participantId },
      { name: "Pizza", date: "2026-12-15" },
    );
    expect(await getRevision(handle.db, eventId)).toBe(before + 1);
    const [latest] = await listActivity(handle.db, eventId);
    expect(latest).toMatchObject({
      action: "update",
      entityType: "event",
      actorParticipant: participantId,
      diff: { name: ["Cena da Mario", "Pizza"], date: ["2026-12-14", "2026-12-15"] },
    });
  });

  it("does not log or bump the revision when nothing changes", async () => {
    const { eventId } = await newEvent();
    const before = await getRevision(handle.db, eventId);
    await updateEvent(
      handle.db,
      { eventId, actorParticipantId: null },
      { name: "Cena da Mario", date: "2026-12-14" },
    );
    expect(await getRevision(handle.db, eventId)).toBe(before);
  });

  it("ignores an actor that does not belong to the event", async () => {
    const other = await newEvent();
    const { eventId } = await newEvent();
    await updateEvent(
      handle.db,
      { eventId, actorParticipantId: other.participantId },
      { name: "X", date: "2026-12-14" },
    );
    const [latest] = await listActivity(handle.db, eventId);
    expect(latest?.actorParticipant).toBeNull();
  });
});

describe("participants", () => {
  it("attributes a self-registered family's creation to itself", async () => {
    const { eventId } = await newEvent();
    const neri = await addParticipant(
      handle.db,
      { eventId, actorParticipantId: null },
      { name: "Neri", weight: 1, satispayId: null },
      { selfRegistration: true },
    );
    const [latest] = await listActivity(handle.db, eventId);
    expect(latest?.actorParticipant).toBe(neri.id);
  });

  it("adds families in order with case-insensitive unique names", async () => {
    const { eventId } = await newEvent();
    const ctx = { eventId, actorParticipantId: null };
    const bianchi = await addParticipant(handle.db, ctx, {
      name: "Bianchi",
      weight: 2.5,
      satispayId: null,
    });
    expect(bianchi.sortOrder).toBe(1);
    await expectDomainError(
      addParticipant(handle.db, ctx, { name: " rossi ", weight: 1, satispayId: null }),
      "duplicate_name",
    );
    const snapshot = await getEventSnapshot(handle.db, eventId);
    expect(snapshot.participants.map((p) => [p.name, p.weight, p.satispayId])).toEqual([
      ["Rossi", 4, "ROSSI-1234"],
      ["Bianchi", 2.5, null],
    ]);
  });

  it("updates name, weight and Satispay id with a diff", async () => {
    const { eventId, participantId } = await newEvent();
    const ctx = { eventId, actorParticipantId: participantId };
    await updateParticipant(handle.db, ctx, participantId, {
      name: "Rossi-Verdi",
      weight: 3.5,
      satispayId: null,
    });
    const snapshot = await getEventSnapshot(handle.db, eventId);
    expect(snapshot.participants[0]).toMatchObject({
      name: "Rossi-Verdi",
      weight: 3.5,
      satispayId: null,
    });
    const [latest] = await listActivity(handle.db, eventId);
    expect(latest?.diff).toEqual({
      name: ["Rossi", "Rossi-Verdi"],
      weight: [4, 3.5],
      satispay: ["ROSSI-1234", null],
    });
  });

  it("allows keeping the same name with different case on update, but not another family's name", async () => {
    const { eventId, participantId } = await newEvent();
    const ctx = { eventId, actorParticipantId: null };
    await addParticipant(handle.db, ctx, { name: "Bianchi", weight: 1, satispayId: null });
    await updateParticipant(handle.db, ctx, participantId, {
      name: "ROSSI",
      weight: 4,
      satispayId: "ROSSI-1234",
    });
    await expectDomainError(
      updateParticipant(handle.db, ctx, participantId, {
        name: "bianchi",
        weight: 4,
        satispayId: null,
      }),
      "duplicate_name",
    );
  });

  it("removes a family without references and frees its name", async () => {
    const { eventId } = await newEvent();
    const ctx = { eventId, actorParticipantId: null };
    const verdi = await addParticipant(handle.db, ctx, {
      name: "Verdi",
      weight: 1,
      satispayId: null,
    });
    await removeParticipant(handle.db, ctx, verdi.id);
    expect((await getEventSnapshot(handle.db, eventId)).participants.map((p) => p.name)).toEqual([
      "Rossi",
    ]);
    await addParticipant(handle.db, ctx, { name: "Verdi", weight: 1, satispayId: null });
  });

  it("rejects operations on families from another event", async () => {
    const other = await newEvent();
    const { eventId } = await newEvent();
    const ctx = { eventId, actorParticipantId: null };
    await expectDomainError(
      updateParticipant(handle.db, ctx, other.participantId, {
        name: "X",
        weight: 1,
        satispayId: null,
      }),
      "not_found",
    );
    await expectDomainError(removeParticipant(handle.db, ctx, other.participantId), "not_found");
  });

  it("enforces the 50-family limit", async () => {
    const { eventId } = await newEvent();
    const ctx = { eventId, actorParticipantId: null };
    for (let i = 1; i < 50; i += 1) {
      await addParticipant(handle.db, ctx, { name: `Famiglia ${i}`, weight: 1, satispayId: null });
    }
    await expectDomainError(
      addParticipant(handle.db, ctx, { name: "Una di troppo", weight: 1, satispayId: null }),
      "limit_reached",
    );
  });

  it("rejects writes to a non-open event", async () => {
    const { eventId } = await newEvent();
    const { events } = await import("@/db/schema");
    const { eq } = await import("drizzle-orm");
    await handle.db.update(events).set({ status: "archived" }).where(eq(events.id, eventId));
    await expectDomainError(
      addParticipant(
        handle.db,
        { eventId, actorParticipantId: null },
        { name: "Neri", weight: 1, satispayId: null },
      ),
      "event_readonly",
    );
  });
});
