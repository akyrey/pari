import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DatabaseHandle } from "@/db/client";
import { eq } from "drizzle-orm";
import { events } from "@/db/schema";
import { createTestDatabase } from "@/test/db";
import {
  addParticipant,
  createEvent,
  getEventSnapshot,
  listActivity,
  removeParticipant,
} from "../events/repository";
import { createExpense, updateExpense } from "../expenses/repository";
import {
  getSettlement,
  recordManualPayment,
  recordPayment,
  removePayment,
  reopenEvent,
} from "./repository";

let handle: DatabaseHandle;
beforeAll(async () => {
  handle = await createTestDatabase();
});
afterAll(async () => {
  await handle.close();
});

/** Rossi pays a 60 € dinner split equally per family between Rossi and Bianchi. */
async function setup() {
  const { eventId, participantId: rossi } = await createEvent(handle.db, {
    name: "Cena",
    date: "2026-12-14",
    family: { name: "Rossi", weight: 4, satispayId: "S6Y-CON--ROSSI1" },
  });
  const ctx = { eventId, actorParticipantId: rossi };
  const { id: bianchi } = await addParticipant(handle.db, ctx, {
    name: "Bianchi",
    weight: 2,
    satispayId: null,
  });
  const { id: expenseId } = await createExpense(handle.db, ctx, {
    title: "Cena",
    date: "2026-12-14",
    payers: [{ participantId: rossi, amountCents: 6000 }],
    splitMode: "equal",
    totalCents: 6000,
    basis: "per_family",
    included: [rossi, bianchi],
  });
  return { ctx, eventId, rossi, bianchi, expenseId };
}

const status = async (eventId: string) => (await getEventSnapshot(handle.db, eventId)).event.status;

describe("settlement repository", () => {
  it("computes balances and the settlement plan", async () => {
    const { eventId, rossi, bianchi } = await setup();
    const settlement = await getSettlement(handle.db, eventId);
    expect(settlement.balances.get(rossi)).toBe(3000);
    expect(settlement.balances.get(bianchi)).toBe(-3000);
    expect(settlement.plan).toEqual([
      { fromParticipantId: bianchi, toParticipantId: rossi, amountCents: 3000 },
    ]);
    expect(settlement.payments).toEqual([]);
    expect(settlement.hasExpenses).toBe(true);
  });

  it("records a planned payment and settles the event automatically", async () => {
    const { ctx, eventId, rossi, bianchi } = await setup();
    const result = await recordPayment(handle.db, ctx, {
      fromParticipantId: bianchi,
      toParticipantId: rossi,
      amountCents: 3000,
    });
    expect(result.settled).toBe(true);
    expect(await status(eventId)).toBe("settled");
    const settlement = await getSettlement(handle.db, eventId);
    expect(settlement.plan).toEqual([]);
    expect(settlement.payments).toMatchObject([
      { id: result.id, fromParticipantId: bianchi, toParticipantId: rossi, amountCents: 3000 },
    ]);
    const actions = (await listActivity(handle.db, eventId)).slice(0, 2);
    expect(actions.map((a) => [a.action, a.entityType])).toEqual([
      ["update", "event"],
      ["create", "payment"],
    ]);
  });

  it("rejects payments that are not in the current plan", async () => {
    const { ctx, rossi, bianchi } = await setup();
    await expect(
      recordPayment(handle.db, ctx, {
        fromParticipantId: bianchi,
        toParticipantId: rossi,
        amountCents: 2999,
      }),
    ).rejects.toMatchObject({ code: "conflict" });
    await expect(
      recordPayment(handle.db, ctx, {
        fromParticipantId: rossi,
        toParticipantId: bianchi,
        amountCents: 3000,
      }),
    ).rejects.toMatchObject({ code: "conflict" });
  });

  it("validates payment input", async () => {
    const { ctx, rossi } = await setup();
    await expect(
      recordPayment(handle.db, ctx, {
        fromParticipantId: rossi,
        toParticipantId: rossi,
        amountCents: 3000,
      }),
    ).rejects.toThrow();
    await expect(
      recordPayment(handle.db, ctx, {
        fromParticipantId: "not-a-uuid",
        toParticipantId: rossi,
        amountCents: 3000,
      }),
    ).rejects.toThrow();
  });

  it("records a payment of any amount, and later expenses still balance", async () => {
    const { ctx, eventId, rossi, bianchi } = await setup();
    // Bianchi hands Rossi 20 € on account, before the plan says so.
    const result = await recordManualPayment(handle.db, ctx, {
      fromParticipantId: bianchi,
      toParticipantId: rossi,
      amountCents: 2000,
    });
    expect(result.settled).toBe(false);
    let settlement = await getSettlement(handle.db, eventId);
    expect(settlement.plan).toEqual([
      { fromParticipantId: bianchi, toParticipantId: rossi, amountCents: 1000 },
    ]);

    // A new 40 € expense paid by Rossi: Bianchi owes 20 € more, the 20 € paid still counts.
    await createExpense(handle.db, ctx, {
      title: "Gelati",
      date: "2026-12-14",
      payers: [{ participantId: rossi, amountCents: 4000 }],
      splitMode: "equal",
      totalCents: 4000,
      basis: "per_family",
      included: [rossi, bianchi],
    });
    settlement = await getSettlement(handle.db, eventId);
    expect(settlement.balances.get(rossi)).toBe(3000);
    expect(settlement.plan).toEqual([
      { fromParticipantId: bianchi, toParticipantId: rossi, amountCents: 3000 },
    ]);
    const [entry] = (await listActivity(handle.db, eventId)).filter(
      (a) => a.entityType === "payment",
    );
    expect(entry).toMatchObject({ action: "create", entityId: result.id });
  });

  it("settles the event when a recorded payment zeroes every balance", async () => {
    const { ctx, eventId, rossi, bianchi } = await setup();
    const result = await recordManualPayment(handle.db, ctx, {
      fromParticipantId: bianchi,
      toParticipantId: rossi,
      amountCents: 3000,
    });
    expect(result.settled).toBe(true);
    expect(await status(eventId)).toBe("settled");
  });

  it("only records payments between live families of this event", async () => {
    const { ctx, rossi } = await setup();
    const other = await setup();
    await expect(
      recordManualPayment(handle.db, ctx, {
        fromParticipantId: other.bianchi,
        toParticipantId: rossi,
        amountCents: 500,
      }),
    ).rejects.toMatchObject({ code: "not_found" });
    await expect(
      recordManualPayment(handle.db, ctx, {
        fromParticipantId: rossi,
        toParticipantId: rossi,
        amountCents: 500,
      }),
    ).rejects.toThrow();
  });

  it("blocks writes while settled and reopens with Riapri", async () => {
    const { ctx, eventId, rossi, bianchi } = await setup();
    const { id } = await recordPayment(handle.db, ctx, {
      fromParticipantId: bianchi,
      toParticipantId: rossi,
      amountCents: 3000,
    });
    await expect(removePayment(handle.db, ctx, id)).rejects.toMatchObject({
      code: "event_readonly",
    });
    await reopenEvent(handle.db, ctx);
    expect(await status(eventId)).toBe("open");
    await reopenEvent(handle.db, ctx); // idempotent
    await removePayment(handle.db, ctx, id);
    expect((await getSettlement(handle.db, eventId)).plan).toHaveLength(1);
  });

  it("keeps payments when expenses change and suggests a refund", async () => {
    const { ctx, eventId, rossi, bianchi, expenseId } = await setup();
    await recordPayment(handle.db, ctx, {
      fromParticipantId: bianchi,
      toParticipantId: rossi,
      amountCents: 3000,
    });
    await reopenEvent(handle.db, ctx);
    await updateExpense(handle.db, ctx, expenseId, 1, {
      title: "Cena",
      date: "2026-12-14",
      payers: [{ participantId: rossi, amountCents: 4000 }],
      splitMode: "equal",
      totalCents: 4000,
      basis: "per_family",
      included: [rossi, bianchi],
    });
    expect((await getSettlement(handle.db, eventId)).plan).toEqual([
      { fromParticipantId: rossi, toParticipantId: bianchi, amountCents: 1000 },
    ]);
  });

  it("prevents removing a family that only appears in a payment", async () => {
    const { ctx, rossi, bianchi, expenseId } = await setup();
    const { id: verdi } = await addParticipant(handle.db, ctx, {
      name: "Verdi",
      weight: 1,
      satispayId: null,
    });
    const dinner = (included: string[]) => ({
      title: "Cena",
      date: "2026-12-14",
      payers: [{ participantId: rossi, amountCents: 6000 }],
      splitMode: "equal" as const,
      totalCents: 6000,
      basis: "per_family" as const,
      included,
    });
    await updateExpense(handle.db, ctx, expenseId, 1, dinner([rossi, bianchi, verdi]));
    await recordPayment(handle.db, ctx, {
      fromParticipantId: verdi,
      toParticipantId: rossi,
      amountCents: 2000,
    });
    await updateExpense(handle.db, ctx, expenseId, 2, dinner([rossi, bianchi]));
    await expect(removeParticipant(handle.db, ctx, verdi)).rejects.toMatchObject({
      code: "participant_in_use",
    });
  });

  it("lets a family be removed once its only payment was unticked", async () => {
    const { ctx, rossi, bianchi, expenseId } = await setup();
    const { id: verdi } = await addParticipant(handle.db, ctx, {
      name: "Verdi",
      weight: 1,
      satispayId: null,
    });
    const dinner = (included: string[]) => ({
      title: "Cena",
      date: "2026-12-14",
      payers: [{ participantId: rossi, amountCents: 6000 }],
      splitMode: "equal" as const,
      totalCents: 6000,
      basis: "per_family" as const,
      included,
    });
    await updateExpense(handle.db, ctx, expenseId, 1, dinner([rossi, bianchi, verdi]));
    const { id } = await recordPayment(handle.db, ctx, {
      fromParticipantId: verdi,
      toParticipantId: rossi,
      amountCents: 2000,
    });
    await removePayment(handle.db, ctx, id);
    await updateExpense(handle.db, ctx, expenseId, 2, dinner([rossi, bianchi]));
    await expect(removeParticipant(handle.db, ctx, verdi)).resolves.toBeUndefined();
  });

  it("refuses to reopen an archived event", async () => {
    const { ctx, eventId } = await setup();
    await handle.db.update(events).set({ status: "archived" }).where(eq(events.id, eventId));
    await expect(reopenEvent(handle.db, ctx)).rejects.toMatchObject({ code: "conflict" });
  });

  it("does not touch payments of another event", async () => {
    const a = await setup();
    const b = await setup();
    const { id } = await recordPayment(handle.db, a.ctx, {
      fromParticipantId: a.bianchi,
      toParticipantId: a.rossi,
      amountCents: 3000,
    });
    await expect(removePayment(handle.db, b.ctx, id)).rejects.toMatchObject({
      code: "not_found",
    });
  });
});
