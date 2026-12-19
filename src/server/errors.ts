export type DomainErrorCode =
  | "not_found"
  | "duplicate_name"
  | "limit_reached"
  | "event_readonly"
  | "participant_in_use"
  | "conflict"
  | "invalid_input"
  | "rate_limited"
  | "verification_failed";

/** An expected, user-facing failure of a domain operation. `code` maps to a translated message. */
export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly details: Readonly<Record<string, unknown>>;

  constructor(code: DomainErrorCode, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = "DomainError";
    this.code = code;
    this.details = details;
  }
}
