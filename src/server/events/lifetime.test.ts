import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DatabaseHandle } from "@/db/client";
import { createTestDatabase } from "@/test/db";
import { addParticipant, createEvent, removeParticipant } from "./repository";
import { assertLifetimeCapacity, LIFETIME_LIMITS } from "./lifetime";

let handle: DatabaseHandle;
beforeAll(async () => {
  handle = await createTestDatabase();
});
afterAll(async () => {
  await handle.close();
});

describe("lifetime row caps", () => {
  it("counts deleted rows too, so add/remove churn cannot grow an event forever", async () => {
    const { eventId, participantId } = await createEvent(handle.db, {
      name: "Churn",
      date: "2026-12-20",
      family: { name: "Rossi", weight: 2, satispayId: null },
    });
    const ctx = { eventId, actorParticipantId: participantId };
    const { id } = await addParticipant(handle.db, ctx, {
      name: "Bianchi",
      weight: 1,
      satispayId: null,
    });
    await removeParticipant(handle.db, ctx, id);

    await expect(
      assertLifetimeCapacity(handle.db, "participants", eventId, 3),
    ).resolves.toBeUndefined();
    await expect(
      assertLifetimeCapacity(handle.db, "participants", eventId, 2),
    ).rejects.toMatchObject({ code: "limit_reached", details: { reason: "lifetime" } });
    await expect(assertLifetimeCapacity(handle.db, "expenses", eventId)).resolves.toBeUndefined();
  });

  it("leaves generous room above the live limits", () => {
    expect(LIFETIME_LIMITS.participants).toBeGreaterThanOrEqual(4 * 50);
    expect(LIFETIME_LIMITS.expenses).toBeGreaterThanOrEqual(4 * 500);
  });
});
