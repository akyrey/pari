import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DatabaseHandle } from "@/db/client";
import type { ExpenseInput } from "@/lib/expenses/input";
import { createTestDatabase } from "@/test/db";
import { DomainError } from "../errors";
import {
  addParticipant,
  createEvent,
  getRevision,
  listActivity,
  removeParticipant,
} from "../events/repository";
import {
  createExpense,
  deleteExpense,
  getExpense,
  listExpenses,
  MAX_EXPENSES_PER_EVENT,
  restoreExpense,
  updateExpense,
} from "./repository";
import { expenses } from "@/db/schema";

let handle: DatabaseHandle;
beforeAll(async () => {
  handle = await createTestDatabase();
});
afterAll(async () => {
  await handle.close();
});

async function setup() {
  const { eventId, participantId: rossi } = await createEvent(handle.db, {
    name: "Cena",
    date: "2026-12-14",
    family: { name: "Rossi", weight: 4, satispayId: null },
  });
  const ctx = { eventId, actorParticipantId: rossi };
  const { id: bianchi } = await addParticipant(handle.db, ctx, {
    name: "Bianchi",
    weight: 2,
    satispayId: null,
  });
  return { ctx, eventId, rossi, bianchi };
}

const equalInput = (rossi: string, bianchi: string, totalCents = 6000): ExpenseInput => ({
  title: "Cena",
  date: "2026-12-14",
  payers: [{ participantId: rossi, amountCents: totalCents }],
  splitMode: "equal",
  totalCents,
  basis: "per_family",
  included: [rossi, bianchi],
});

const expectCode = async (promise: Promise<unknown>, code: string) => {
  await expect(promise).rejects.toMatchObject({ code });
};

describe("expenses repository", () => {
  it("creates and lists an equal expense as an engine expense", async () => {
    const { ctx, eventId, rossi, bianchi } = await setup();
    const { id } = await createExpense(handle.db, ctx, equalInput(rossi, bianchi));
    const [record] = await listExpenses(handle.db, eventId);
    expect(record).toMatchObject({
      version: 1,
      date: "2026-12-14",
      createdBy: rossi,
      expense: {
        id,
        splitMode: "equal",
        basis: "per_family",
        totalCents: 6000,
        included: [rossi, bianchi],
      },
    });
  });

  it("round-trips exact and itemized expenses", async () => {
    const { ctx, eventId, rossi, bianchi } = await setup();
    await createExpense(handle.db, ctx, {
      title: "Spesa",
      date: "2026-12-14",
      payers: [{ participantId: bianchi, amountCents: 1000 }],
      splitMode: "exact",
      totalCents: 1000,
      shares: [
        { participantId: rossi, amountCents: 700 },
        { participantId: bianchi, amountCents: 300 },
      ],
    });
    await createExpense(handle.db, ctx, {
      title: "Pizzeria",
      date: "2026-12-14",
      payers: [
        { participantId: rossi, amountCents: 2000 },
        { participantId: bianchi, amountCents: 1400 },
      ],
      splitMode: "itemized",
      items: [
        { label: "Margherita", quantity: 2, unitPriceCents: 800, assignees: [rossi] },
        { label: "Birra", quantity: 3, unitPriceCents: 500, assignees: [rossi, bianchi] },
      ],
      extras: [{ label: "Coperto", amountCents: 300, distribution: "equal" }],
    });
    const records = await listExpenses(handle.db, eventId);
    expect(records.map((r) => r.expense.splitMode)).toEqual(["exact", "itemized"]);
    const itemized = records[1]!.expense;
    expect(itemized).toMatchObject({
      totalCents: 3400,
      items: [
        { label: "Margherita", quantity: 2, unitPriceCents: 800, assignees: [rossi] },
        { label: "Birra", quantity: 3, unitPriceCents: 500, assignees: [rossi, bianchi] },
      ],
      extras: [{ label: "Coperto", amountCents: 300, distribution: "equal" }],
    });
  });

  it("validates with the money engine", async () => {
    const { ctx, rossi, bianchi } = await setup();
    await expectCode(
      createExpense(handle.db, ctx, {
        ...equalInput(rossi, bianchi),
        payers: [{ participantId: rossi, amountCents: 5000 }],
      }),
      "payers_mismatch",
    );
  });

  it("rejects families from another event", async () => {
    const { ctx, rossi } = await setup();
    const other = await setup();
    await expectCode(
      createExpense(handle.db, ctx, equalInput(rossi, other.bianchi)),
      "unknown_participant",
    );
  });

  it("updates with optimistic concurrency and logs a diff", async () => {
    const { ctx, eventId, rossi, bianchi } = await setup();
    const { id } = await createExpense(handle.db, ctx, equalInput(rossi, bianchi));
    const result = await updateExpense(handle.db, ctx, id, 1, {
      ...equalInput(rossi, bianchi, 8500),
      title: "Cena!",
    });
    expect(result.version).toBe(2);
    const [latest] = await listActivity(handle.db, eventId);
    expect(latest).toMatchObject({
      action: "update",
      entityType: "expense",
      diff: { title: ["Cena", "Cena!"], totalCents: [6000, 8500] },
    });

    const stale = updateExpense(handle.db, ctx, id, 1, equalInput(rossi, bianchi, 100));
    await expect(stale).rejects.toBeInstanceOf(DomainError);
    await expect(stale).rejects.toMatchObject({ code: "conflict", details: { currentVersion: 2 } });
    expect((await getExpense(handle.db, eventId, id))?.expense.totalCents).toBe(8500);
  });

  it("soft-deletes and restores, bumping the revision each time", async () => {
    const { ctx, eventId, rossi, bianchi } = await setup();
    const { id } = await createExpense(handle.db, ctx, equalInput(rossi, bianchi));
    const before = await getRevision(handle.db, eventId);
    await deleteExpense(handle.db, ctx, id);
    expect(await listExpenses(handle.db, eventId)).toEqual([]);
    expect(
      (await listExpenses(handle.db, eventId, { includeDeleted: true }))[0]?.deletedAt,
    ).toBeInstanceOf(Date);
    await expectCode(updateExpense(handle.db, ctx, id, 1, equalInput(rossi, bianchi)), "not_found");
    await restoreExpense(handle.db, ctx, id);
    expect(await listExpenses(handle.db, eventId)).toHaveLength(1);
    expect(await getRevision(handle.db, eventId)).toBe(before + 2);
    expect((await listActivity(handle.db, eventId)).slice(0, 2).map((a) => a.action)).toEqual([
      "restore",
      "delete",
    ]);
  });

  it("refuses to restore an expense when the event is at the expense limit", async () => {
    const { ctx, eventId, rossi, bianchi } = await setup();
    const { id } = await createExpense(handle.db, ctx, equalInput(rossi, bianchi));
    await deleteExpense(handle.db, ctx, id);
    await handle.db.insert(expenses).values(
      Array.from({ length: MAX_EXPENSES_PER_EVENT }, () => ({
        eventId,
        title: "Riempitivo",
        date: "2026-12-14",
        totalCents: 100,
        splitMode: "exact" as const,
      })),
    );
    await expectCode(restoreExpense(handle.db, ctx, id), "limit_reached");
  });

  it("prevents removing a family referenced by an expense, even a deleted one", async () => {
    const { ctx, rossi, bianchi } = await setup();
    const { id } = await createExpense(handle.db, ctx, equalInput(rossi, bianchi));
    await expectCode(removeParticipant(handle.db, ctx, bianchi), "participant_in_use");
    await deleteExpense(handle.db, ctx, id);
    await expectCode(removeParticipant(handle.db, ctx, bianchi), "participant_in_use");
  });

  it("does not leak expenses across events", async () => {
    const a = await setup();
    const b = await setup();
    const { id } = await createExpense(handle.db, a.ctx, equalInput(a.rossi, a.bianchi));
    expect(await getExpense(handle.db, b.eventId, id)).toBeNull();
    await expectCode(deleteExpense(handle.db, b.ctx, id), "not_found");
    await expectCode(
      getExpense(handle.db, b.eventId, "not-a-uuid").then(
        (r) => r ?? Promise.reject(new DomainError("not_found", "")),
      ),
      "not_found",
    );
  });
});
