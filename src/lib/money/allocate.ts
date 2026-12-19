import { assertCents, type Cents } from "./cents";
import { MoneyError } from "./errors";

/** Weights may carry up to 3 decimals (e.g. 0.5 heads, 33.333 %). */
const WEIGHT_SCALE = 1000;
const WEIGHT_TOLERANCE = 1e-6;

function toScaledWeight(weight: number): bigint {
  if (!Number.isFinite(weight) || weight < 0) {
    throw new MoneyError("invalid_weights", "weights must be finite and non-negative");
  }
  const scaled = Math.round(weight * WEIGHT_SCALE);
  if (Math.abs(scaled - weight * WEIGHT_SCALE) > WEIGHT_TOLERANCE) {
    throw new MoneyError("invalid_weights", "weights may have at most 3 decimals");
  }
  return BigInt(scaled);
}

/**
 * Splits `totalCents` proportionally to `weights` with the largest-remainder method.
 * Leftover cents go to the largest fractional parts; ties go to the earlier entry, so callers
 * must pass entries in a stable order (participant creation order, then id).
 * Negative totals are allocated symmetrically: allocate(-t, w) = -allocate(t, w).
 */
export function allocate(totalCents: Cents, weights: readonly number[]): Cents[] {
  assertCents(totalCents, "total");
  if (weights.length === 0)
    throw new MoneyError("invalid_weights", "at least one weight is required");
  const scaled = weights.map(toScaledWeight);
  const weightSum = scaled.reduce((a, b) => a + b, 0n);
  if (weightSum === 0n) throw new MoneyError("invalid_weights", "weights must not all be zero");

  const sign = totalCents < 0 ? -1 : 1;
  const magnitude = BigInt(Math.abs(totalCents));
  const floors = scaled.map((w) => (magnitude * w) / weightSum);
  const remainders = scaled.map((w) => (magnitude * w) % weightSum);
  let leftover = Number(magnitude - floors.reduce((a, b) => a + b, 0n));

  const order = remainders
    .map((remainder, index) => ({ remainder, index }))
    .toSorted((a, b) =>
      a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1,
    );

  const result = floors.map(Number);
  for (const { index } of order) {
    if (leftover === 0) break;
    result[index]! += 1;
    leftover -= 1;
  }
  return result.map((cents) => (cents === 0 ? 0 : sign * cents));
}
