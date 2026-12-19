import { MoneyError } from "./errors";

/** Integer euro cents. */
export type Cents = number;

/** Largest amount the engine accepts in one place: €10,000,000. */
export const MAX_CENTS = 1_000_000_000;

export function assertCents(value: number, label = "amount"): asserts value is Cents {
  if (!Number.isSafeInteger(value) || Math.abs(value) > MAX_CENTS) {
    throw new MoneyError("invalid_amount", `${label} must be an integer number of cents`, {
      label,
    });
  }
}

export function sumCents(values: Iterable<Cents>): Cents {
  let total = 0;
  for (const value of values) total += value;
  return total;
}
