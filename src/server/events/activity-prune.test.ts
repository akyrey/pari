import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DatabaseHandle } from "@/db/client";
import { createTestDatabase } from "@/test/db";
import { pruneActivity } from "./activity-prune";
import { createEvent, listActivity, updateEvent } from "./repository";

let handle: DatabaseHandle;
beforeAll(async () => {
  handle = await createTestDatabase();
});
afterAll(async () => {
  await handle.close();
});

async function eventWithEntries(name: string, renames: number) {
  const { eventId, participantId } = await createEvent(handle.db, {
    name,
    date: "2026-12-20",
    family: { name: "Rossi", weight: 2, satispayId: null },
  });
  for (let i = 0; i < renames; i += 1) {
    await updateEvent(
      handle.db,
      { eventId, actorParticipantId: participantId },
      { name: `${name} ${i}`, date: "2026-12-20" },
    );
  }
  return eventId;
}

describe("pruneActivity", () => {
  it("keeps only the newest entries of each event", async () => {
    const busy = await eventWithEntries("Busy", 5);
    const quiet = await eventWithEntries("Quiet", 0);
    const before = await listActivity(handle.db, busy);
    const quietBefore = await listActivity(handle.db, quiet);

    const removed = await pruneActivity(handle.db, 3);
    expect(removed).toBeGreaterThanOrEqual(before.length - 3);
    expect(await listActivity(handle.db, busy)).toEqual(before.slice(0, 3));
    expect(await listActivity(handle.db, quiet)).toEqual(quietBefore);
    expect(await pruneActivity(handle.db, 3)).toBe(0);
  });
});
