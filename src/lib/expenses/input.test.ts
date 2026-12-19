import { describe, expect, it } from "vitest";
import { expenseInputSchema, toEngineExpense } from "./input";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";

const base = {
  title: " Cena ",
  date: "2026-12-14",
  payers: [{ participantId: A, amountCents: 3000 }],
};

describe("expenseInputSchema", () => {
  it("parses an equal expense", () => {
    const parsed = expenseInputSchema.parse({
      ...base,
      splitMode: "equal",
      totalCents: 3000,
      basis: "per_head",
      included: [A, B],
    });
    expect(parsed).toMatchObject({ title: "Cena", splitMode: "equal", basis: "per_head" });
  });

  it("parses an exact expense", () => {
    const parsed = expenseInputSchema.parse({
      ...base,
      splitMode: "exact",
      totalCents: 3000,
      shares: [{ participantId: B, amountCents: 3000 }],
    });
    expect(parsed.splitMode).toBe("exact");
  });

  it("parses an itemized expense with a discount", () => {
    const parsed = expenseInputSchema.parse({
      ...base,
      splitMode: "itemized",
      items: [{ label: "Pizza", quantity: 2, unitPriceCents: 1600, assignees: [A] }],
      extras: [{ label: "Sconto", amountCents: -200, distribution: "proportional" }],
    });
    expect(toEngineExpense(parsed, "x").totalCents).toBe(3000);
  });

  it.each([
    [
      "an empty title",
      {
        ...base,
        title: " ",
        splitMode: "equal",
        totalCents: 1,
        basis: "per_family",
        included: [A],
      },
    ],
    [
      "no payers",
      {
        ...base,
        payers: [],
        splitMode: "equal",
        totalCents: 1,
        basis: "per_family",
        included: [A],
      },
    ],
    [
      "a non-uuid family",
      { ...base, splitMode: "equal", totalCents: 1, basis: "per_family", included: ["x"] },
    ],
    [
      "a fractional amount",
      { ...base, splitMode: "equal", totalCents: 1.5, basis: "per_family", included: [A] },
    ],
    ["an unknown mode", { ...base, splitMode: "random" }],
    [
      "too many items",
      {
        ...base,
        splitMode: "itemized",
        items: Array.from({ length: 101 }, () => ({
          label: "x",
          quantity: 1,
          unitPriceCents: 1,
          assignees: [A],
        })),
        extras: [],
      },
    ],
  ])("rejects %s", (_name, input) => {
    expect(expenseInputSchema.safeParse(input).success).toBe(false);
  });
});

describe("toEngineExpense", () => {
  it("maps equal input to the engine type", () => {
    const parsed = expenseInputSchema.parse({
      ...base,
      splitMode: "equal",
      totalCents: 3000,
      basis: "per_family",
      included: [A],
    });
    expect(toEngineExpense(parsed, "e1")).toEqual({
      id: "e1",
      title: "Cena",
      totalCents: 3000,
      payers: [{ participantId: A, amountCents: 3000 }],
      splitMode: "equal",
      basis: "per_family",
      included: [A],
    });
  });

  it("gives items and extras stable ids", () => {
    const parsed = expenseInputSchema.parse({
      ...base,
      splitMode: "itemized",
      items: [{ label: "Pizza", quantity: 1, unitPriceCents: 3000, assignees: [A] }],
      extras: [],
    });
    const expense = toEngineExpense(parsed, "e1");
    expect(expense.splitMode === "itemized" && expense.items[0]?.id).toBe("item-0");
  });
});
