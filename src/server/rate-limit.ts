import { createHmac } from "node:crypto";
import { and, eq, lt, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { rateLimits } from "@/db/schema";
import { DomainError } from "./errors";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const RETENTION_MS = 24 * HOUR;

/** SPEC §8.1, per client IP. */
export const RATE_LIMITS = {
  create: { limit: 10, windowMs: HOUR },
  write: { limit: 120, windowMs: MINUTE },
  upload: { limit: 30, windowMs: HOUR },
  /** Lookups of unknown tokens only, so polling a valid event is never throttled. */
  lookup: { limit: 60, windowMs: MINUTE },
} as const;

export type RateLimitBucket = keyof typeof RATE_LIMITS;

const windowOf = (bucket: RateLimitBucket, now: Date) => {
  const { windowMs } = RATE_LIMITS[bucket];
  return new Date(Math.floor(now.getTime() / windowMs) * windowMs);
};

/** Keyed hash of the client address: rate-limit rows never store an IP (SPEC §8.2). */
export function subjectFor(address: string, secret: string): string {
  return createHmac("sha256", secret).update(address).digest("base64url").slice(0, 22);
}

/** Counts one request (fixed window, atomic upsert); false once the limit is exceeded. */
export async function consumeRateLimit(
  db: Database,
  bucket: RateLimitBucket,
  subject: string,
  now = new Date(),
  scale = 1,
): Promise<boolean> {
  const [row] = await db
    .insert(rateLimits)
    .values({ key: `${bucket}:${subject}`, windowStart: windowOf(bucket, now), count: 1 })
    .onConflictDoUpdate({
      target: [rateLimits.key, rateLimits.windowStart],
      set: { count: sql`${rateLimits.count} + 1` },
    })
    .returning({ count: rateLimits.count });
  return (row?.count ?? 0) <= RATE_LIMITS[bucket].limit * scale;
}

/** Throws `rate_limited` if the subject is already over the limit, without counting. */
export async function assertNotLimited(
  db: Database,
  bucket: RateLimitBucket,
  subject: string,
  now = new Date(),
  scale = 1,
): Promise<void> {
  const [row] = await db
    .select({ count: rateLimits.count })
    .from(rateLimits)
    .where(
      and(
        eq(rateLimits.key, `${bucket}:${subject}`),
        eq(rateLimits.windowStart, windowOf(bucket, now)),
      ),
    );
  if ((row?.count ?? 0) > RATE_LIMITS[bucket].limit * scale) {
    throw new DomainError("rate_limited", "too many requests");
  }
}

export async function pruneRateLimits(db: Database, now = new Date()): Promise<number> {
  const removed = await db
    .delete(rateLimits)
    .where(lt(rateLimits.windowStart, new Date(now.getTime() - RETENTION_MS)))
    .returning({ key: rateLimits.key });
  return removed.length;
}
