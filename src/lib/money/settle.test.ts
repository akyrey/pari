import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { settle } from "./settle";
import { MoneyError } from "./errors";
import type { Transfer } from "./types";

const apply = (balances: Map<string, number>, transfers: readonly Transfer[]) => {
  const next = new Map(balances);
  for (const t of transfers) {
    next.set(t.fromParticipantId, next.get(t.fromParticipantId)! + t.amountCents);
    next.set(t.toParticipantId, next.get(t.toParticipantId)! - t.amountCents);
  }
  return next;
};

describe("settle", () => {
  it("returns no transfers when everyone is even", () => {
    expect(
      settle(
        new Map([
          ["a", 0],
          ["b", 0],
        ]),
      ),
    ).toEqual([]);
  });

  it("matches the largest debtor with the largest creditor", () => {
    const balances = new Map([
      ["rossi", 6000],
      ["bianchi", -3000],
      ["verdi", -3000],
    ]);
    expect(settle(balances)).toEqual([
      { fromParticipantId: "bianchi", toParticipantId: "rossi", amountCents: 3000 },
      { fromParticipantId: "verdi", toParticipantId: "rossi", amountCents: 3000 },
    ]);
  });

  it("chains partial transfers", () => {
    const balances = new Map([
      ["a", 5000],
      ["b", 1000],
      ["c", -4000],
      ["d", -2000],
    ]);
    expect(settle(balances)).toEqual([
      { fromParticipantId: "c", toParticipantId: "a", amountCents: 4000 },
      { fromParticipantId: "d", toParticipantId: "a", amountCents: 1000 },
      { fromParticipantId: "d", toParticipantId: "b", amountCents: 1000 },
    ]);
  });

  it("rejects balances that do not sum to zero", () => {
    expect(() =>
      settle(
        new Map([
          ["a", 1],
          ["b", 0],
        ]),
      ),
    ).toThrow(MoneyError);
  });

  it("rejects non-integer balances", () => {
    expect(() =>
      settle(
        new Map([
          ["a", 0.5],
          ["b", -0.5],
        ]),
      ),
    ).toThrow(MoneyError);
  });

  describe("properties", () => {
    const balancesArb = fc
      .array(fc.integer({ min: -1_000_000, max: 1_000_000 }), { minLength: 1, maxLength: 50 })
      .map((values) => {
        const sum = values.reduce((a, b) => a + b, 0);
        const adjusted = [...values, -sum];
        return new Map(adjusted.map((v, i) => [`p${i}`, v]));
      });

    it("zeroes every balance with at most n − 1 positive transfers", () => {
      fc.assert(
        fc.property(balancesArb, (balances) => {
          const transfers = settle(balances);
          expect([...apply(balances, transfers).values()].every((v) => v === 0)).toBe(true);
          expect(transfers.length).toBeLessThanOrEqual(Math.max(0, balances.size - 1));
          expect(
            transfers.every((t) => t.amountCents > 0 && t.fromParticipantId !== t.toParticipantId),
          ).toBe(true);
        }),
      );
    });

    it("is deterministic", () => {
      fc.assert(
        fc.property(balancesArb, (balances) => {
          expect(settle(balances)).toEqual(settle(balances));
        }),
      );
    });
  });
});
