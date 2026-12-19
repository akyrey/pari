import { describe, expect, it } from "vitest";
import { ratiosToAmounts } from "./exact-helpers";
import { MoneyError } from "./errors";
import { family } from "./fixtures";

describe("ratiosToAmounts", () => {
  it("converts percentages into amounts that sum to the total", () => {
    const shares = ratiosToAmounts(
      10000,
      [
        { participantId: "verdi", ratio: 33.33 },
        { participantId: "rossi", ratio: 66.67 },
      ],
      family,
    );
    expect(shares).toEqual([
      { participantId: "rossi", amountCents: 6667 },
      { participantId: "verdi", amountCents: 3333 },
    ]);
  });

  it("converts ratios such as 2:1", () => {
    const shares = ratiosToAmounts(
      1000,
      [
        { participantId: "rossi", ratio: 2 },
        { participantId: "bianchi", ratio: 1 },
      ],
      family,
    );
    expect(shares.map((s) => s.amountCents)).toEqual([667, 333]);
  });

  it("rejects unknown families and all-zero ratios", () => {
    expect(() => ratiosToAmounts(100, [{ participantId: "ghost", ratio: 1 }], family)).toThrow(
      MoneyError,
    );
    expect(() => ratiosToAmounts(100, [{ participantId: "rossi", ratio: 0 }], family)).toThrow(
      MoneyError,
    );
  });
});
