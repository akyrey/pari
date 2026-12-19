export type MoneyErrorCode =
  | "invalid_amount"
  | "invalid_weights"
  | "unknown_participant"
  | "duplicate_participant"
  | "no_participants"
  | "payers_mismatch"
  | "exact_mismatch"
  | "item_unassigned"
  | "invalid_item"
  | "total_mismatch"
  | "non_positive_total"
  | "negative_share"
  | "unbalanced";

/** A domain error from the money engine. `code` is stable and maps to a translated message. */
export class MoneyError extends Error {
  readonly code: MoneyErrorCode;
  readonly details: Readonly<Record<string, unknown>>;

  constructor(code: MoneyErrorCode, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = "MoneyError";
    this.code = code;
    this.details = details;
  }
}
