import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { allocate } from "./allocate";
import { MoneyError } from "./errors";

describe("allocate", () => {
  it("splits evenly divisible totals exactly", () => {
    expect(allocate(900, [1, 1, 1])).toEqual([300, 300, 300]);
  });

  it("gives leftover cents to the largest fractional parts", () => {
    // 1000 / 3 = 333.33 each → one extra cent, tie broken by position
    expect(allocate(1000, [1, 1, 1])).toEqual([334, 333, 333]);
    // 100 * [0.5, 1, 1.5] / 3 = [16.67, 33.33, 50] → 16.67 has the largest fraction
    expect(allocate(100, [0.5, 1, 1.5])).toEqual([17, 33, 50]);
  });

  it("breaks ties by input order (stable key supplied by the caller)", () => {
    expect(allocate(2, [1, 1, 1])).toEqual([1, 1, 0]);
  });

  it("supports fractional weights such as children counting 0.5", () => {
    expect(allocate(5000, [2, 2.5])).toEqual([2222, 2778]);
  });

  it("gives zero to zero-weight entries", () => {
    expect(allocate(100, [0, 1, 0])).toEqual([0, 100, 0]);
  });

  it("allocates negative totals symmetrically", () => {
    expect(allocate(-1000, [1, 1, 1])).toEqual([-334, -333, -333]);
    expect(allocate(-100, [0.5, 1, 1.5])).toEqual([-17, -33, -50]);
  });

  it("allocates zero as zeros", () => {
    expect(allocate(0, [1, 2])).toEqual([0, 0]);
  });

  it("handles very large integer weights (e.g. cent subtotals) exactly", () => {
    expect(allocate(1, [999_999_999, 999_999_999, 1])).toEqual([1, 0, 0]);
    expect(allocate(300, [100_000_000_000, 200_000_000_000])).toEqual([100, 200]);
  });

  it.each([
    ["non-integer total", () => allocate(10.5, [1])],
    ["unsafe total", () => allocate(Number.MAX_SAFE_INTEGER + 1, [1])],
    ["no weights", () => allocate(10, [])],
    ["all-zero weights", () => allocate(10, [0, 0])],
    ["negative weight", () => allocate(10, [1, -1])],
    ["non-finite weight", () => allocate(10, [Number.NaN])],
    ["too many decimals", () => allocate(10, [0.0001])],
    ["too many decimals on a large weight", () => allocate(100, [123456789.0004, 1])],
  ])("rejects %s", (_name, call) => {
    expect(call).toThrow(MoneyError);
  });

  describe("properties", () => {
    const weight = fc.integer({ min: 0, max: 400 }).map((n) => n / 20); // 0..20 step 0.05
    const weights = fc
      .array(weight, { minLength: 1, maxLength: 50 })
      .filter((ws) => ws.some((w) => w > 0));
    const total = fc.integer({ min: -10_000_000, max: 10_000_000 });

    it("preserves the total", () => {
      fc.assert(
        fc.property(total, weights, (t, ws) => {
          expect(allocate(t, ws).reduce((a, b) => a + b, 0)).toBe(t);
        }),
      );
    });

    it("keeps every share within one cent of its exact share", () => {
      fc.assert(
        fc.property(total, weights, (t, ws) => {
          const sum = ws.reduce((a, b) => a + b, 0);
          allocate(t, ws).forEach((share, i) => {
            expect(Math.abs(share - (t * ws[i]!) / sum)).toBeLessThan(1 + 1e-9);
          });
        }),
      );
    });

    it("is deterministic and symmetric for negative totals", () => {
      fc.assert(
        fc.property(total, weights, (t, ws) => {
          expect(allocate(t, ws)).toEqual(allocate(t, ws));
          expect(allocate(-t, ws).map((n) => -n + 0)).toEqual(allocate(t, ws).map((n) => n + 0));
        }),
      );
    });

    it("returns only safe integers", () => {
      fc.assert(
        fc.property(total, weights, (t, ws) => {
          expect(allocate(t, ws).every(Number.isSafeInteger)).toBe(true);
        }),
      );
    });
  });
});
