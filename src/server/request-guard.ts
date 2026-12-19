import "server-only";
import { headers } from "next/headers";
import type { Database } from "@/db/client";
import { env } from "@/lib/env";
import { clientAddress } from "./client-address";
import { DomainError } from "./errors";
import { findEventByToken } from "./events/repository";
import { consumeRateLimit, assertNotLimited, subjectFor, type RateLimitBucket } from "./rate-limit";
import { signingSecret } from "./secrets";

/** Rate-limit identity of the current request (keyed hash of the client IP). */
export async function requestSubject(): Promise<string> {
  return subjectFor(clientAddress(await headers()), signingSecret());
}

/** Counts this request against each bucket; throws `rate_limited` when any is exhausted. */
export async function consumeLimits(
  db: Database,
  buckets: readonly RateLimitBucket[],
  subject?: string,
): Promise<void> {
  const who = subject ?? (await requestSubject());
  for (const bucket of buckets) {
    if (!(await consumeRateLimit(db, bucket, who, new Date(), env().RATE_LIMIT_SCALE))) {
      throw new DomainError("rate_limited", "too many requests", { bucket });
    }
  }
}

/**
 * Token lookup with brute-force protection (SPEC §8.1): clients that recently tried too many
 * unknown tokens are refused outright; every miss is counted.
 */
export async function lookupEvent(db: Database, token: string, subject?: string) {
  const who = subject ?? (await requestSubject());
  const scale = env().RATE_LIMIT_SCALE;
  // Independent reads, run together to save a round trip on every page load and poll.
  const [, event] = await Promise.all([
    assertNotLimited(db, "lookup", who, new Date(), scale),
    findEventByToken(db, token),
  ]);
  if (!event) await consumeRateLimit(db, "lookup", who, new Date(), scale);
  return event;
}
