import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DatabaseHandle } from "@/db/client";
import { createTestDatabase } from "@/test/db";
import { DomainError } from "./errors";
import {
  assertNotLimited,
  consumeRateLimit,
  pruneRateLimits,
  RATE_LIMITS,
  subjectFor,
} from "./rate-limit";

let handle: DatabaseHandle;
beforeAll(async () => {
  handle = await createTestDatabase();
});
afterAll(async () => {
  await handle.close();
});

const NOW = new Date("2026-12-20T10:00:30Z");

describe("rate limits", () => {
  it("allows up to the limit within a window, then refuses", async () => {
    const { limit } = RATE_LIMITS.create;
    for (let i = 0; i < limit; i += 1) {
      expect(await consumeRateLimit(handle.db, "create", "ip-a", NOW)).toBe(true);
    }
    expect(await consumeRateLimit(handle.db, "create", "ip-a", NOW)).toBe(false);
    // Other subjects and other buckets are independent.
    expect(await consumeRateLimit(handle.db, "create", "ip-b", NOW)).toBe(true);
    expect(await consumeRateLimit(handle.db, "write", "ip-a", NOW)).toBe(true);
  });

  it("starts a fresh count in the next window", async () => {
    const { limit, windowMs } = RATE_LIMITS.lookup;
    for (let i = 0; i <= limit; i += 1) await consumeRateLimit(handle.db, "lookup", "ip-c", NOW);
    expect(await consumeRateLimit(handle.db, "lookup", "ip-c", NOW)).toBe(false);
    const next = new Date(NOW.getTime() + windowMs);
    expect(await consumeRateLimit(handle.db, "lookup", "ip-c", next)).toBe(true);
  });

  it("checks without consuming", async () => {
    const { limit } = RATE_LIMITS.lookup;
    await expect(assertNotLimited(handle.db, "lookup", "ip-d", NOW)).resolves.toBeUndefined();
    for (let i = 0; i < limit; i += 1) await consumeRateLimit(handle.db, "lookup", "ip-d", NOW);
    await expect(assertNotLimited(handle.db, "lookup", "ip-d", NOW)).resolves.toBeUndefined();
    await consumeRateLimit(handle.db, "lookup", "ip-d", NOW);
    await expect(assertNotLimited(handle.db, "lookup", "ip-d", NOW)).rejects.toBeInstanceOf(
      DomainError,
    );
  });

  it("scales limits for load tests and E2E", async () => {
    const { limit } = RATE_LIMITS.create;
    for (let i = 0; i < limit * 3; i += 1) {
      expect(await consumeRateLimit(handle.db, "create", "ip-f", NOW, 3)).toBe(true);
    }
    expect(await consumeRateLimit(handle.db, "create", "ip-f", NOW, 3)).toBe(false);
  });

  it("prunes old windows", async () => {
    await consumeRateLimit(handle.db, "write", "ip-e", NOW);
    const dayLater = new Date(NOW.getTime() + 25 * 60 * 60 * 1000);
    expect(await pruneRateLimits(handle.db, dayLater)).toBeGreaterThan(0);
    expect(await pruneRateLimits(handle.db, dayLater)).toBe(0);
  });

  it("derives a keyed, non-reversible subject from the client address", () => {
    const a = subjectFor("203.0.113.7", "k".repeat(32));
    expect(a).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(a).not.toContain("203");
    expect(subjectFor("203.0.113.7", "k".repeat(32))).toBe(a);
    expect(subjectFor("203.0.113.8", "k".repeat(32))).not.toBe(a);
    expect(subjectFor("203.0.113.7", "j".repeat(32))).not.toBe(a);
  });
});
