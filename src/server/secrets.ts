import "server-only";
import { env, type Env } from "@/lib/env";

/** Used only outside production when SIGNING_SECRET is unset (production requires it). */
const DEV_SIGNING_SECRET = "pari-development-only-signing-secret";

export function signingSecret(config: Env = env()): string {
  if (config.SIGNING_SECRET) return config.SIGNING_SECRET;
  if (config.NODE_ENV === "production") throw new Error("SIGNING_SECRET is required");
  return DEV_SIGNING_SECRET;
}
