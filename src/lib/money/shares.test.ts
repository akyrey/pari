import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { computeShares, itemizedTotal } from "./shares";
import { MoneyError } from "./errors";
import { bianchi, family, rossi, verdi } from "./fixtures";
import type { EqualExpense, ExactExpense, ItemizedExpense } from "./types";

const pay = (totalCents: number) => [{ participantId: "rossi", amountCents: totalCents }];

function equal(totalCents: number, overrides: Partial<EqualExpense> = {}): EqualExpense {
  return {
    id: "e1",
    title: "Cena",
    totalCents,
    payers: pay(totalCents),
    splitMode: "equal",
    basis: "per_family",
    included: ["rossi", "bianchi", "verdi"],
    ...overrides,
  };
}

function exact(totalCents: number, shares: ExactExpense["shares"]): ExactExpense {
  return {
    id: "e2",
    title: "Spesa",
    totalCents,
    payers: pay(totalCents),
    splitMode: "exact",
    shares,
  };
}

function itemized(
  items: ItemizedExpense["items"],
  extras: ItemizedExpense["extras"] = [],
  totalCents?: number,
): ItemizedExpense {
  const draft = {
    id: "e3",
    title: "Pizzeria",
    payers: [],
    splitMode: "itemized",
    items,
    extras,
  } as const;
  const total = totalCents ?? itemizedTotal(draft);
  return { ...draft, totalCents: total, payers: pay(total) };
}

const expectCode = (call: () => unknown, code: MoneyError["code"]) => {
  expect(call).toThrow(MoneyError);
  try {
    call();
  } catch (error) {
    expect((error as MoneyError).code).toBe(code);
  }
};

describe("computeShares — equal", () => {
  it("splits per family", () => {
    expect(Object.fromEntries(computeShares(equal(10000), family))).toEqual({
      rossi: 3334,
      bianchi: 3333,
      verdi: 3333,
    });
  });

  it("splits per head by weight", () => {
    // weights 4 / 2.5 / 2 → 8.5 heads
    const shares = computeShares(equal(8500, { basis: "per_head" }), family);
    expect(Object.fromEntries(shares)).toEqual({ rossi: 4000, bianchi: 2500, verdi: 2000 });
  });

  it("splits among a subset only", () => {
    const shares = computeShares(equal(1000, { included: ["verdi", "rossi"] }), family);
    expect(Object.fromEntries(shares)).toEqual({ rossi: 500, verdi: 500 });
  });

  it("orders tie-breaks by participant sort order, not by the included list order", () => {
    const shares = computeShares(equal(1001, { included: ["verdi", "rossi"] }), family);
    expect(shares.get("rossi")).toBe(501);
    expect(shares.get("verdi")).toBe(500);
  });

  it("rejects an empty, duplicated or unknown inclusion list", () => {
    expectCode(() => computeShares(equal(1000, { included: [] }), family), "no_participants");
    expectCode(
      () => computeShares(equal(1000, { included: ["rossi", "rossi"] }), family),
      "duplicate_participant",
    );
    expectCode(
      () => computeShares(equal(1000, { included: ["ghost"] }), family),
      "unknown_participant",
    );
  });

  it("rejects a non-positive total", () => {
    expectCode(() => computeShares(equal(0), family), "non_positive_total");
  });
});

describe("computeShares — exact", () => {
  it("uses the entered amounts; families not entered owe nothing", () => {
    const shares = computeShares(
      exact(5000, [
        { participantId: "rossi", amountCents: 3000 },
        { participantId: "verdi", amountCents: 2000 },
      ]),
      family,
    );
    expect(Object.fromEntries(shares)).toEqual({ rossi: 3000, verdi: 2000 });
  });

  it("rejects amounts that do not sum to the total", () => {
    expectCode(
      () => computeShares(exact(5000, [{ participantId: "rossi", amountCents: 4999 }]), family),
      "exact_mismatch",
    );
  });

  it("rejects negative amounts, duplicates and unknown families", () => {
    expectCode(
      () =>
        computeShares(
          exact(1000, [
            { participantId: "rossi", amountCents: 1500 },
            { participantId: "verdi", amountCents: -500 },
          ]),
          family,
        ),
      "invalid_amount",
    );
    expectCode(
      () =>
        computeShares(
          exact(1000, [
            { participantId: "rossi", amountCents: 500 },
            { participantId: "rossi", amountCents: 500 },
          ]),
          family,
        ),
      "duplicate_participant",
    );
    expectCode(
      () => computeShares(exact(1000, [{ participantId: "ghost", amountCents: 1000 }]), family),
      "unknown_participant",
    );
  });
});

describe("computeShares — itemized", () => {
  it("multiplies quantity by unit price and splits each item equally among its assignees", () => {
    const expense = itemized([
      { id: "i1", label: "Margherita", quantity: 2, unitPriceCents: 800, assignees: ["rossi"] },
      {
        id: "i2",
        label: "Acqua",
        quantity: 1,
        unitPriceCents: 301,
        assignees: ["rossi", "bianchi", "verdi"],
      },
    ]);
    expect(expense.totalCents).toBe(1901);
    expect(Object.fromEntries(computeShares(expense, family))).toEqual({
      rossi: 1701,
      bianchi: 100,
      verdi: 100,
    });
  });

  it("distributes proportional extras by item subtotal", () => {
    const expense = itemized(
      [
        { id: "i1", label: "Pizza", quantity: 1, unitPriceCents: 3000, assignees: ["rossi"] },
        { id: "i2", label: "Pizza", quantity: 1, unitPriceCents: 1000, assignees: ["verdi"] },
      ],
      [{ id: "x1", label: "Coperto", amountCents: 800, distribution: "proportional" }],
    );
    expect(Object.fromEntries(computeShares(expense, family))).toEqual({
      rossi: 3600,
      verdi: 1200,
    });
  });

  it("distributes equal extras among families with at least one item", () => {
    const expense = itemized(
      [
        { id: "i1", label: "Pizza", quantity: 1, unitPriceCents: 3000, assignees: ["rossi"] },
        { id: "i2", label: "Pizza", quantity: 1, unitPriceCents: 1000, assignees: ["verdi"] },
      ],
      [{ id: "x1", label: "Mancia", amountCents: 500, distribution: "equal" }],
    );
    expect(Object.fromEntries(computeShares(expense, family))).toEqual({
      rossi: 3250,
      verdi: 1250,
    });
  });

  it("applies discounts as negative extras", () => {
    const expense = itemized(
      [
        { id: "i1", label: "Menu", quantity: 1, unitPriceCents: 2000, assignees: ["rossi"] },
        { id: "i2", label: "Menu", quantity: 1, unitPriceCents: 2000, assignees: ["bianchi"] },
      ],
      [{ id: "x1", label: "Sconto 10%", amountCents: -400, distribution: "proportional" }],
    );
    expect(expense.totalCents).toBe(3600);
    expect(Object.fromEntries(computeShares(expense, family))).toEqual({
      rossi: 1800,
      bianchi: 1800,
    });
  });

  it("falls back to an equal split of proportional extras when every subtotal is zero", () => {
    const expense = itemized(
      [
        {
          id: "i1",
          label: "Omaggio",
          quantity: 1,
          unitPriceCents: 0,
          assignees: ["rossi", "verdi"],
        },
      ],
      [{ id: "x1", label: "Coperto", amountCents: 400, distribution: "proportional" }],
    );
    expect(Object.fromEntries(computeShares(expense, family))).toEqual({ rossi: 200, verdi: 200 });
  });

  it("rejects items without assignees", () => {
    const expense = itemized([
      { id: "i1", label: "Vino", quantity: 1, unitPriceCents: 1500, assignees: [] },
    ]);
    expectCode(() => computeShares(expense, family), "item_unassigned");
  });

  it("rejects invalid quantities and prices", () => {
    expectCode(
      () =>
        computeShares(
          itemized(
            [{ id: "i1", label: "x", quantity: 0, unitPriceCents: 100, assignees: ["rossi"] }],
            [],
            100,
          ),
          family,
        ),
      "invalid_item",
    );
    expectCode(
      () =>
        computeShares(
          itemized(
            [{ id: "i1", label: "x", quantity: 1.5, unitPriceCents: 100, assignees: ["rossi"] }],
            [],
            150,
          ),
          family,
        ),
      "invalid_item",
    );
    expectCode(
      () =>
        computeShares(
          itemized(
            [{ id: "i1", label: "x", quantity: 1, unitPriceCents: -100, assignees: ["rossi"] }],
            [],
            100,
          ),
          family,
        ),
      "invalid_item",
    );
  });

  it("rejects a stated total that differs from the derived total", () => {
    const expense = itemized(
      [{ id: "i1", label: "Pizza", quantity: 1, unitPriceCents: 1000, assignees: ["rossi"] }],
      [],
      1200,
    );
    expectCode(() => computeShares(expense, family), "total_mismatch");
  });

  it("rejects a non-positive derived total", () => {
    const expense = itemized(
      [{ id: "i1", label: "Pizza", quantity: 1, unitPriceCents: 1000, assignees: ["rossi"] }],
      [{ id: "x1", label: "Sconto", amountCents: -1000, distribution: "proportional" }],
    );
    expectCode(() => computeShares(expense, family), "non_positive_total");
  });

  it("rejects a discount that would make a family's share negative", () => {
    const expense = itemized(
      [
        { id: "i1", label: "Caffè", quantity: 1, unitPriceCents: 100, assignees: ["rossi"] },
        { id: "i2", label: "Cena", quantity: 1, unitPriceCents: 5000, assignees: ["verdi"] },
      ],
      [{ id: "x1", label: "Buono", amountCents: -1000, distribution: "equal" }],
    );
    expectCode(() => computeShares(expense, family), "negative_share");
  });

  it("rejects assignees that are not participants", () => {
    const expense = itemized([
      { id: "i1", label: "x", quantity: 1, unitPriceCents: 100, assignees: ["ghost"] },
    ]);
    expectCode(() => computeShares(expense, family), "unknown_participant");
  });
});

describe("computeShares — properties", () => {
  const participantIds = fc.subarray(["rossi", "bianchi", "verdi"], { minLength: 1 });

  it("equal shares always sum to the total", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10_000_000 }),
        participantIds,
        fc.constantFrom("per_family", "per_head" as const),
        (total, included, basis) => {
          const shares = computeShares(equal(total, { included, basis }), family);
          expect([...shares.values()].reduce((a, b) => a + b, 0)).toBe(total);
        },
      ),
    );
  });

  it("itemized shares always sum to the derived total", () => {
    const item = fc.record({
      quantity: fc.integer({ min: 1, max: 10 }),
      unitPriceCents: fc.integer({ min: 0, max: 100_000 }),
      assignees: participantIds,
    });
    const extra = fc.record({
      amountCents: fc.integer({ min: 0, max: 5_000 }),
      distribution: fc.constantFrom("proportional", "equal" as const),
    });
    fc.assert(
      fc.property(
        fc.array(item, { minLength: 1, maxLength: 20 }),
        fc.array(extra, { maxLength: 3 }),
        (is, xs) => {
          const expense = itemized(
            is.map((i, n) => ({ ...i, id: `i${n}`, label: `item ${n}` })),
            xs.map((x, n) => ({ ...x, id: `x${n}`, label: `extra ${n}` })),
          );
          fc.pre(expense.totalCents > 0);
          const shares = computeShares(expense, family);
          expect([...shares.values()].reduce((a, b) => a + b, 0)).toBe(expense.totalCents);
        },
      ),
    );
  });

  it("is unaffected by the order participants are passed in", () => {
    const expense = equal(1001, { basis: "per_head" });
    expect(computeShares(expense, [verdi, rossi, bianchi])).toEqual(computeShares(expense, family));
  });

  it("rejects itemized expenses without items or with an oversized item", () => {
    expectCode(() => computeShares(itemized([], [], 100), family), "invalid_item");
    expectCode(
      () =>
        computeShares(
          itemized(
            [
              {
                id: "i1",
                label: "x",
                quantity: 1000,
                unitPriceCents: 999_999_999,
                assignees: ["rossi"],
              },
            ],
            [],
            1,
          ),
          family,
        ),
      "invalid_item",
    );
  });
});

describe("itemizedTotal — bounds", () => {
  it("rejects a receipt whose total exceeds the money cap", () => {
    const items = Array.from({ length: 3 }, (_, i) => ({
      id: `i${i}`,
      label: "x",
      quantity: 1,
      unitPriceCents: 900_000_000,
      assignees: [rossi.id],
    }));
    expect(() => itemizedTotal({ items, extras: [] })).toThrow(MoneyError);
  });
});
