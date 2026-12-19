import type { Cents } from "@/lib/money/cents";

export type ParseResult<E extends string> = { ok: true; value: string } | { ok: false; error: E };

/** A way to pay someone back. v1 implements only Satispay (SPEC §7.4). */
export interface PaymentMethod<E extends string = string> {
  readonly kind: string;
  readonly label: string;
  /** Validates user input (e.g. a pasted link) and returns the value to store. */
  readonly parse: (input: string) => ParseResult<E>;
  /** Builds a deep link that pre-fills `amountCents`. */
  readonly buildLink: (value: string, amountCents: Cents) => string;
}
