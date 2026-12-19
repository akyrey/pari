import { describe, expect, it } from "vitest";
import { explain } from "./explain";
import { family } from "./fixtures";
import type { Expense, Payment } from "./types";

const dinner: Expense = {
  id: "e1",
  title: "Cena",
  totalCents: 8500,
  payers: [{ participantId: "rossi", amountCents: 8500 }],
  splitMode: "equal",
  basis: "per_head",
  included: ["rossi", "bianchi", "verdi"],
};

const pizza: Expense = {
  id: "e2",
  title: "Pizzeria",
  totalCents: 2400,
  payers: [{ participantId: "verdi", amountCents: 2400 }],
  splitMode: "itemized",
  items: [
    { id: "i1", label: "Margherita", quantity: 1, unitPriceCents: 800, assignees: ["bianchi"] },
    { id: "i2", label: "Diavola", quantity: 1, unitPriceCents: 1200, assignees: ["verdi"] },
  ],
  extras: [{ id: "x1", label: "Coperto", amountCents: 400, distribution: "equal" }],
};

const taxi: Expense = {
  id: "e3",
  title: "Taxi",
  totalCents: 3000,
  payers: [{ participantId: "rossi", amountCents: 3000 }],
  splitMode: "exact",
  shares: [{ participantId: "rossi", amountCents: 3000 }],
  deletedAt: "2026-12-19",
};

const payments: Payment[] = [
  { id: "p1", fromParticipantId: "bianchi", toParticipantId: "rossi", amountCents: 1000 },
  {
    id: "p2",
    fromParticipantId: "rossi",
    toParticipantId: "verdi",
    amountCents: 100,
    deletedAt: new Date(),
  },
];

describe("explain", () => {
  const result = explain("bianchi", [dinner, pizza, taxi], payments, family);

  it("lists each active expense the family is involved in with what they paid and owe", () => {
    expect(result.expenses.map((e) => e.expenseId)).toEqual(["e1", "e2"]);
    expect(result.expenses[0]).toMatchObject({
      title: "Cena",
      splitMode: "equal",
      basis: "per_head",
      weight: 2.5,
      paidCents: 0,
      shareCents: 2500,
      netCents: -2500,
    });
  });

  it("includes item and extra lines for itemized expenses", () => {
    expect(result.expenses[1]).toMatchObject({
      splitMode: "itemized",
      shareCents: 1000,
      items: [{ itemId: "i1", label: "Margherita", shareCents: 800 }],
      extras: [{ extraId: "x1", label: "Coperto", shareCents: 200 }],
    });
  });

  it("lists active payments sent and received and the final balance", () => {
    expect(result.paymentsSent).toEqual([
      { paymentId: "p1", counterpartId: "rossi", amountCents: 1000 },
    ]);
    expect(result.paymentsReceived).toEqual([]);
    expect(result.balanceCents).toBe(-2500);
  });

  it("includes expenses where the family only paid", () => {
    const verdi = explain("verdi", [pizza], [], family);
    expect(verdi.expenses[0]).toMatchObject({ paidCents: 2400, shareCents: 1400, netCents: 1000 });
  });

  it("omits expenses that do not involve the family", () => {
    expect(explain("rossi", [pizza], [], family).expenses).toEqual([]);
  });

  it("shows exact splits without item lines", () => {
    const exact: Expense = { ...taxi, deletedAt: null };
    const rossi = explain("rossi", [exact], [], family);
    expect(rossi.expenses[0]).toMatchObject({ splitMode: "exact", shareCents: 3000, netCents: 0 });
    expect(rossi.expenses[0]).not.toHaveProperty("items");
  });

  it("lists payments received", () => {
    expect(explain("rossi", [dinner], payments, family).paymentsReceived).toEqual([
      { paymentId: "p1", counterpartId: "bianchi", amountCents: 1000 },
    ]);
  });

  it("shows a payer with no items in an itemized expense with empty lines", () => {
    const paidByRossi: Expense = {
      ...pizza,
      payers: [{ participantId: "rossi", amountCents: 2400 }],
    };
    expect(explain("rossi", [paidByRossi], [], family).expenses[0]).toMatchObject({
      paidCents: 2400,
      shareCents: 0,
      items: [],
      extras: [],
    });
  });

  it("shows a per-family payer who is not included in the split", () => {
    const lunch: Expense = {
      ...dinner,
      basis: "per_family",
      included: ["rossi", "bianchi"],
      totalCents: 2000,
      payers: [{ participantId: "verdi", amountCents: 2000 }],
    };
    const verdi = explain("verdi", [lunch], [], family).expenses[0];
    expect(verdi).toMatchObject({
      basis: "per_family",
      paidCents: 2000,
      shareCents: 0,
      netCents: 2000,
    });
    expect(verdi).not.toHaveProperty("weight");
  });

  it("returns an empty explanation for a family that is not part of the event", () => {
    expect(explain("ghost", [dinner], [], family)).toMatchObject({ balanceCents: 0, expenses: [] });
  });
});
