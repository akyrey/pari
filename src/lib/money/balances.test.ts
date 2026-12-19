import { describe, expect, it } from "vitest";
import { computeBalances } from "./balances";
import { family } from "./fixtures";
import type { Expense, Payment } from "./types";

const dinner: Expense = {
  id: "e1",
  title: "Cena",
  totalCents: 9000,
  payers: [{ participantId: "rossi", amountCents: 9000 }],
  splitMode: "equal",
  basis: "per_family",
  included: ["rossi", "bianchi", "verdi"],
};

describe("computeBalances", () => {
  it("is zero for everyone with no expenses", () => {
    expect(Object.fromEntries(computeBalances([], [], family))).toEqual({
      rossi: 0,
      bianchi: 0,
      verdi: 0,
    });
  });

  it("credits payers and debits shares", () => {
    expect(Object.fromEntries(computeBalances([dinner], [], family))).toEqual({
      rossi: 6000,
      bianchi: -3000,
      verdi: -3000,
    });
  });

  it("accounts for payments sent and received", () => {
    const payments: Payment[] = [
      { id: "p1", fromParticipantId: "bianchi", toParticipantId: "rossi", amountCents: 3000 },
    ];
    expect(Object.fromEntries(computeBalances([dinner], payments, family))).toEqual({
      rossi: 3000,
      bianchi: 0,
      verdi: -3000,
    });
  });

  it("ignores soft-deleted expenses and payments", () => {
    const deletedPayment: Payment = {
      id: "p1",
      fromParticipantId: "bianchi",
      toParticipantId: "rossi",
      amountCents: 3000,
      deletedAt: new Date(),
    };
    expect(
      Object.fromEntries(
        computeBalances(
          [{ ...dinner, deletedAt: "2026-12-19T10:00:00Z" }],
          [deletedPayment],
          family,
        ),
      ),
    ).toEqual({ rossi: 0, bianchi: 0, verdi: 0 });
  });

  it("always sums to zero", () => {
    const second: Expense = {
      id: "e2",
      title: "Gelato",
      totalCents: 1001,
      payers: [
        { participantId: "verdi", amountCents: 501 },
        { participantId: "bianchi", amountCents: 500 },
      ],
      splitMode: "equal",
      basis: "per_head",
      included: ["rossi", "bianchi", "verdi"],
    };
    const balances = computeBalances([dinner, second], [], family);
    expect([...balances.values()].reduce((a, b) => a + b, 0)).toBe(0);
  });

  it("rejects payments involving unknown families or non-positive amounts", () => {
    expect(() =>
      computeBalances(
        [],
        [{ id: "p", fromParticipantId: "ghost", toParticipantId: "rossi", amountCents: 1 }],
        family,
      ),
    ).toThrow(/unknown/);
    expect(() =>
      computeBalances(
        [],
        [{ id: "p", fromParticipantId: "verdi", toParticipantId: "rossi", amountCents: 0 }],
        family,
      ),
    ).toThrow(/positive/);
  });

  it("rejects a payment from a family to itself", () => {
    expect(() =>
      computeBalances(
        [],
        [{ id: "p", fromParticipantId: "rossi", toParticipantId: "rossi", amountCents: 100 }],
        family,
      ),
    ).toThrow(/itself/);
  });
});
