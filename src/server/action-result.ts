import { ZodError } from "zod";
import { MoneyError } from "@/lib/money/errors";
import { DomainError } from "./errors";
import { logError } from "./log";

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: string;
      fieldErrors?: Record<string, string>;
      details?: Readonly<Record<string, unknown>>;
    };

/**
 * Retryable failures: Postgres lock_not_available, query_canceled (statement timeout) and
 * idle_in_transaction timeout, plus postgres.js / socket codes for a dropped connection.
 */
const BUSY_CODES = new Set([
  "55P03",
  "57014",
  "25P03",
  "CONNECT_TIMEOUT",
  "CONNECTION_CLOSED",
  "CONNECTION_DESTROYED",
  "CONNECTION_ENDED",
  "ECONNRESET",
]);
const MAX_CAUSE_DEPTH = 5;

/** Drizzle wraps driver errors; the Postgres SQLSTATE sits somewhere down the cause chain. */
function isDatabaseBusy(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH && current instanceof Error; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string" && BUSY_CODES.has(code)) return true;
    current = current.cause;
  }
  return false;
}

/** Runs a server action body and converts expected failures into serializable results. */
export async function runAction<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    if (error instanceof ZodError) {
      const fieldErrors = Object.fromEntries(
        error.issues.map((issue) => [issue.path.join("."), issue.message]),
      );
      return { ok: false, error: "invalid_input", fieldErrors };
    }
    if (error instanceof DomainError || error instanceof MoneyError) {
      const hasDetails = Object.keys(error.details).length > 0;
      return { ok: false, error: error.code, ...(hasDetails ? { details: error.details } : {}) };
    }
    logError("server action failed", error);
    return { ok: false, error: isDatabaseBusy(error) ? "busy" : "unexpected" };
  }
}
