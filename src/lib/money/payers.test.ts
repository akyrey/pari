import { describe, expect, it } from "vitest";
import { validatePayers } from "./payers";
import { MoneyError } from "./errors";
import { family } from "./fixtures";

describe("validatePayers", () => {
  it("accepts a single payer of the full total", () => {
    expect(() =>
      validatePayers(5000, [{ participantId: "rossi", amountCents: 5000 }], family),
    ).not.toThrow();
  });

  it("accepts several payers summing to the total", () => {
    expect(() =>
      validatePayers(
        5000,
        [
          { participantId: "rossi", amountCents: 3000 },
          { participantId: "verdi", amountCents: 2000 },
        ],
        family,
      ),
    ).not.toThrow();
  });

  it.each([
    ["no payers", []],
    ["a sum below the total", [{ participantId: "rossi", amountCents: 4000 }]],
    [
      "a zero amount",
      [
        { participantId: "rossi", amountCents: 5000 },
        { participantId: "verdi", amountCents: 0 },
      ],
    ],
    [
      "a duplicate payer",
      [
        { participantId: "rossi", amountCents: 2500 },
        { participantId: "rossi", amountCents: 2500 },
      ],
    ],
    ["an unknown payer", [{ participantId: "ghost", amountCents: 5000 }]],
  ])("rejects %s", (_name, payers) => {
    expect(() => validatePayers(5000, payers, family)).toThrow(MoneyError);
  });

  it("reports the difference for a mismatch", () => {
    try {
      validatePayers(5000, [{ participantId: "rossi", amountCents: 4000 }], family);
    } catch (error) {
      expect((error as MoneyError).code).toBe("payers_mismatch");
      expect((error as MoneyError).details).toEqual({ differenceCents: 1000 });
    }
  });
});
