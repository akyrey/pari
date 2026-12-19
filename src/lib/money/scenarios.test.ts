import { describe, expect, it } from "vitest";
import { computeBalances } from "./balances";
import { settle } from "./settle";
import type { Expense, Participant } from "./types";

const sum = (values: Iterable<number>) => [...values].reduce((a, b) => a + b, 0);

describe("scenario: pizza dinner with coperto", () => {
  const families: Participant[] = [
    { id: "rossi", name: "Rossi", weight: 4, sortOrder: 0 },
    { id: "bianchi", name: "Bianchi", weight: 3, sortOrder: 1 },
    { id: "neri", name: "Neri", weight: 2, sortOrder: 2 },
  ];
  // Receipt: 4 margherita, 3 diavola, 2 birre, 1 acqua shared, coperto 9 × 2,50, 10% sconto app.
  const receipt: Expense = {
    id: "pizza",
    title: "Pizzeria Da Mario",
    totalCents: 8280,
    payers: [{ participantId: "rossi", amountCents: 8280 }],
    splitMode: "itemized",
    items: [
      { id: "m", label: "Margherita", quantity: 2, unitPriceCents: 750, assignees: ["rossi"] },
      {
        id: "m2",
        label: "Margherita",
        quantity: 2,
        unitPriceCents: 750,
        assignees: ["bianchi", "neri"],
      },
      {
        id: "d",
        label: "Diavola",
        quantity: 3,
        unitPriceCents: 900,
        assignees: ["rossi", "bianchi"],
      },
      { id: "b", label: "Birra", quantity: 2, unitPriceCents: 500, assignees: ["neri"] },
      {
        id: "a",
        label: "Acqua",
        quantity: 1,
        unitPriceCents: 250,
        assignees: ["rossi", "bianchi", "neri"],
      },
    ],
    extras: [
      { id: "c", label: "Coperto", amountCents: 2250, distribution: "proportional" },
      { id: "s", label: "Sconto app", amountCents: -920, distribution: "proportional" },
    ],
  };

  it("settles with everyone paying the payer back", () => {
    const balances = computeBalances([receipt], [], families);
    expect(sum(balances.values())).toBe(0);
    expect(balances.get("rossi")).toBeGreaterThan(0);
    const transfers = settle(balances);
    expect(transfers.every((t) => t.toParticipantId === "rossi")).toBe(true);
    expect(sum(transfers.map((t) => t.amountCents))).toBe(balances.get("rossi"));
  });
});

describe("scenario: weekend with three payers", () => {
  const families: Participant[] = [
    { id: "a", name: "Esposito", weight: 2, sortOrder: 0 },
    { id: "b", name: "Romano", weight: 4, sortOrder: 1 },
    { id: "c", name: "Colombo", weight: 3.5, sortOrder: 2 },
    { id: "d", name: "Ricci", weight: 1, sortOrder: 3 },
  ];
  const all = ["a", "b", "c", "d"];
  const expenses: Expense[] = [
    {
      id: "house",
      title: "Casa",
      totalCents: 60000,
      payers: [{ participantId: "a", amountCents: 60000 }],
      splitMode: "equal",
      basis: "per_family",
      included: all,
    },
    {
      id: "groceries",
      title: "Spesa",
      totalCents: 18753,
      payers: [
        { participantId: "b", amountCents: 10000 },
        { participantId: "c", amountCents: 8753 },
      ],
      splitMode: "equal",
      basis: "per_head",
      included: all,
    },
    {
      id: "fuel",
      title: "Benzina",
      totalCents: 9000,
      payers: [{ participantId: "c", amountCents: 9000 }],
      splitMode: "exact",
      shares: [
        { participantId: "b", amountCents: 4500 },
        { participantId: "c", amountCents: 4500 },
      ],
    },
  ];

  it("produces a zero-sum plan of at most n − 1 transfers that zeroes everyone", () => {
    const balances = computeBalances(expenses, [], families);
    expect(sum(balances.values())).toBe(0);
    const transfers = settle(balances);
    expect(transfers.length).toBeLessThanOrEqual(3);
    const after = new Map(balances);
    for (const t of transfers) {
      after.set(t.fromParticipantId, after.get(t.fromParticipantId)! + t.amountCents);
      after.set(t.toParticipantId, after.get(t.toParticipantId)! - t.amountCents);
    }
    expect([...after.values()].every((v) => v === 0)).toBe(true);
  });

  it("matches hand-computed balances", () => {
    // house: 15000 each; groceries per head (10.5 heads): a 3572, b 7144, c 6251, d 1786
    expect(Object.fromEntries(computeBalances(expenses, [], families))).toEqual({
      a: 60000 - 15000 - 3572,
      b: 10000 - 15000 - 7144 - 4500,
      c: 8753 + 9000 - 15000 - 6251 - 4500,
      d: -15000 - 1786,
    });
  });
});
