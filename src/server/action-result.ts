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
    return { ok: false, error: "unexpected" };
  }
}
