import "server-only";
import { and, asc, count, eq, gt, inArray, isNull, lt, or, sql, sum } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { attachments, expenses } from "@/db/schema";
import { DomainError } from "../errors";
import { isUuid } from "../events/repository";
import {
  withEventWrite,
  type Executor,
  type Transaction,
  type WriteContext,
} from "../events/write";
import { storagePath } from "../storage/types";
import type { StorageDriver, StoredObject, UploadTarget } from "../storage/types";
import {
  ATTACHMENT_BYTES_PER_EVENT,
  ATTACHMENT_MIMES,
  ATTACHMENTS_PER_EXPENSE,
  MAX_ATTACHMENT_BYTES,
  type AttachmentMime,
} from "@/lib/attachments/limits";
import type { AttachmentItem } from "@/lib/attachments/item";
import { sniffMime } from "./magic";

export type { AttachmentItem };

const DAY_MS = 24 * 60 * 60 * 1000;

export const ATTACHMENT_LIMITS = {
  perExpense: ATTACHMENTS_PER_EXPENSE,
  perEventBytes: ATTACHMENT_BYTES_PER_EVENT,
  maxBytes: MAX_ATTACHMENT_BYTES,
  /** Unconfirmed uploads older than this stop counting towards quotas and get purged. */
  pendingTtlMs: DAY_MS,
  /** Files stay restorable this long after their attachment or expense is deleted. */
  retentionMs: 30 * DAY_MS,
} as const;

const PURGE_BATCH = 200;

export const uploadRequestSchema = z
  .object({
    expenseId: z.uuid(),
    mime: z.enum(ATTACHMENT_MIMES),
    sizeBytes: z.number().int().positive(),
  })
  .refine((input) => input.sizeBytes <= ATTACHMENT_LIMITS.maxBytes[input.mime], {
    message: "too_large",
    path: ["sizeBytes"],
  });

export type UploadRequest = z.input<typeof uploadRequestSchema>;

export interface AttachmentView {
  readonly id: string;
  readonly expenseId: string;
  readonly mime: AttachmentMime;
  readonly sizeBytes: number;
  readonly storagePath: string;
}

/** Rows that occupy quota: ready ones, plus uploads still in flight. */
const countsTowardsQuota = (now: Date) =>
  and(
    isNull(attachments.deletedAt),
    or(
      eq(attachments.status, "ready"),
      gt(attachments.createdAt, new Date(now.getTime() - ATTACHMENT_LIMITS.pendingTtlMs)),
    ),
  );

async function assertLiveExpense(tx: Executor, eventId: string, expenseId: string) {
  const [row] = await tx
    .select({ id: expenses.id })
    .from(expenses)
    .where(
      and(eq(expenses.id, expenseId), eq(expenses.eventId, eventId), isNull(expenses.deletedAt)),
    );
  if (!row) throw new DomainError("not_found", "expense not found");
}

async function assertQuota(tx: Transaction, eventId: string, expenseId: string, size: number) {
  const now = new Date();
  const [perExpense] = await tx
    .select({ n: count() })
    .from(attachments)
    .where(and(eq(attachments.expenseId, expenseId), countsTowardsQuota(now)));
  if ((perExpense?.n ?? 0) >= ATTACHMENT_LIMITS.perExpense) {
    throw new DomainError("limit_reached", "too many attachments", { reason: "per_expense" });
  }
  const [perEvent] = await tx
    .select({ bytes: sum(attachments.sizeBytes) })
    .from(attachments)
    .where(and(eq(attachments.eventId, eventId), countsTowardsQuota(now)));
  if (Number(perEvent?.bytes ?? 0) + size > ATTACHMENT_LIMITS.perEventBytes) {
    throw new DomainError("limit_reached", "event storage full", { reason: "per_event" });
  }
}

/**
 * Reserves a pending attachment and returns where to upload it. Runs under the event lock
 * so concurrent requests cannot overshoot quotas; it logs nothing until confirmed.
 */
export async function requestUpload(
  db: Database,
  storage: StorageDriver,
  ctx: WriteContext,
  raw: UploadRequest,
): Promise<{ attachmentId: string; upload: UploadTarget }> {
  const parsed = uploadRequestSchema.safeParse(raw);
  if (!parsed.success) throw new DomainError("invalid_input", "invalid attachment");
  const input = parsed.data;
  const row = await withEventWrite(db, ctx, async (tx) => {
    await assertLiveExpense(tx, ctx.eventId, input.expenseId);
    await assertQuota(tx, ctx.eventId, input.expenseId, input.sizeBytes);
    const id = crypto.randomUUID();
    const [inserted] = await tx
      .insert(attachments)
      .values({
        id,
        eventId: ctx.eventId,
        expenseId: input.expenseId,
        storagePath: storagePath(ctx.eventId, id),
        mime: input.mime,
        sizeBytes: input.sizeBytes,
      })
      .returning();
    if (!inserted) throw new Error("attachment insert returned no row");
    return { result: inserted, log: [] };
  });
  const upload = await storage.createUploadUrl(row.storagePath, row.mime, input.sizeBytes);
  return { attachmentId: row.id, upload };
}

type AttachmentRow = typeof attachments.$inferSelect;

async function findAttachment(
  db: Executor,
  eventId: string,
  id: string,
): Promise<AttachmentRow | null> {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select()
    .from(attachments)
    .where(and(eq(attachments.id, id), eq(attachments.eventId, eventId)));
  return row ?? null;
}

function isAcceptable(stored: StoredObject, pending: { mime: AttachmentMime }): boolean {
  const recordedType = stored.contentType?.split(";")[0]?.trim().toLowerCase();
  return (
    stored.bytes.length > 0 &&
    sniffMime(stored.bytes) === pending.mime &&
    // Supabase serves the type the uploader sent: it must be the declared one.
    (recordedType === undefined || recordedType === pending.mime)
  );
}

async function rejectUpload(db: Database, storage: StorageDriver, row: AttachmentRow) {
  await storage.remove([row.storagePath]);
  await db
    .delete(attachments)
    .where(and(eq(attachments.id, row.id), eq(attachments.status, "pending")));
  throw new DomainError("invalid_input", "uploaded file rejected", { reason: "bad_file" });
}

/**
 * Verifies the uploaded object (no larger than declared, so quotas hold; magic bytes and
 * stored type match) and makes the attachment visible.
 */
export async function confirmUpload(
  db: Database,
  storage: StorageDriver,
  ctx: WriteContext,
  id: string,
): Promise<void> {
  const pending = await findAttachment(db, ctx.eventId, id);
  const expiredBefore = Date.now() - ATTACHMENT_LIMITS.pendingTtlMs;
  if (
    !pending ||
    pending.status !== "pending" ||
    pending.deletedAt ||
    pending.createdAt.getTime() < expiredBefore
  ) {
    throw new DomainError("not_found", "attachment not found");
  }
  const stored = await storage.read(pending.storagePath, pending.sizeBytes);
  if (stored === null || stored === "too_large" || !isAcceptable(stored, pending)) {
    return rejectUpload(db, storage, pending);
  }
  await withEventWrite(db, ctx, async (tx) => {
    await assertLiveExpense(tx, ctx.eventId, pending.expenseId);
    const updated = await tx
      .update(attachments)
      .set({ status: "ready", sizeBytes: stored.bytes.length })
      .where(and(eq(attachments.id, id), eq(attachments.status, "pending")))
      .returning({ id: attachments.id });
    if (updated.length === 0) throw new DomainError("not_found", "attachment not found");
    return {
      result: undefined,
      log: [
        {
          action: "create",
          entityType: "attachment",
          entityId: id,
          diff: { expenseId: pending.expenseId, mime: pending.mime },
        },
      ],
    };
  });
}

export async function deleteAttachment(db: Database, ctx: WriteContext, id: string): Promise<void> {
  await withEventWrite(db, ctx, async (tx) => {
    const current = await findAttachment(tx, ctx.eventId, id);
    if (!current || current.status !== "ready" || current.deletedAt) {
      throw new DomainError("not_found", "attachment not found");
    }
    await tx
      .update(attachments)
      .set({ deletedAt: sql`now()` })
      .where(eq(attachments.id, id));
    return {
      result: undefined,
      log: [
        {
          action: "delete",
          entityType: "attachment",
          entityId: id,
          diff: { expenseId: current.expenseId },
        },
      ],
    };
  });
}

/** Number of visible attachments per expense (for the expense list). */
export async function countAttachments(
  db: Executor,
  eventId: string,
): Promise<Map<string, number>> {
  const rows = await db
    .select({ expenseId: attachments.expenseId, n: count() })
    .from(attachments)
    .where(
      and(
        eq(attachments.eventId, eventId),
        eq(attachments.status, "ready"),
        isNull(attachments.deletedAt),
        isNull(attachments.purgedAt),
      ),
    )
    .groupBy(attachments.expenseId);
  return new Map(rows.map((row) => [row.expenseId, row.n]));
}

/** Visible attachments (ready, not deleted, file still stored), oldest first. */
export async function listAttachments(
  db: Executor,
  eventId: string,
  expenseId?: string,
): Promise<AttachmentView[]> {
  return db
    .select({
      id: attachments.id,
      expenseId: attachments.expenseId,
      mime: attachments.mime,
      sizeBytes: attachments.sizeBytes,
      storagePath: attachments.storagePath,
    })
    .from(attachments)
    .where(
      and(
        eq(attachments.eventId, eventId),
        expenseId ? eq(attachments.expenseId, expenseId) : undefined,
        eq(attachments.status, "ready"),
        isNull(attachments.deletedAt),
        isNull(attachments.purgedAt),
      ),
    )
    .orderBy(asc(attachments.createdAt), asc(attachments.id));
}

export const READ_URL_TTL_SECONDS = 60 * 60;

export async function withReadUrls(
  storage: StorageDriver,
  views: readonly AttachmentView[],
): Promise<AttachmentItem[]> {
  if (views.length === 0) return [];
  const urls = await storage.createReadUrls(
    views.map((view) => view.storagePath),
    READ_URL_TTL_SECONDS,
  );
  return views.map(({ storagePath: path, ...view }) => ({ ...view, url: urls.get(path) ?? null }));
}

/**
 * Removes stored files whose attachment or expense was deleted more than 30 days ago, and
 * abandoned uploads. Returns how many rows were processed. Safe to re-run.
 */
export async function purgeAttachments(
  db: Database,
  storage: StorageDriver,
  now = new Date(),
): Promise<number> {
  const retentionCutoff = new Date(now.getTime() - ATTACHMENT_LIMITS.retentionMs);
  const pendingCutoff = new Date(now.getTime() - ATTACHMENT_LIMITS.pendingTtlMs);
  let total = 0;
  for (;;) {
    const rows = await db
      .select({ id: attachments.id, path: attachments.storagePath, status: attachments.status })
      .from(attachments)
      .innerJoin(expenses, eq(expenses.id, attachments.expenseId))
      .where(
        and(
          isNull(attachments.purgedAt),
          or(
            lt(attachments.deletedAt, retentionCutoff),
            lt(expenses.deletedAt, retentionCutoff),
            and(eq(attachments.status, "pending"), lt(attachments.createdAt, pendingCutoff)),
          ),
        ),
      )
      .limit(PURGE_BATCH);
    if (rows.length === 0) return total;
    await storage.remove(rows.map((row) => row.path));
    const ids = (status: "pending" | "ready") =>
      rows.filter((row) => row.status === status).map((row) => row.id);
    const pendingIds = ids("pending");
    const readyIds = ids("ready");
    if (pendingIds.length > 0) {
      await db
        .delete(attachments)
        .where(and(inArray(attachments.id, pendingIds), eq(attachments.status, "pending")));
    }
    if (readyIds.length > 0) {
      await db.update(attachments).set({ purgedAt: now }).where(inArray(attachments.id, readyIds));
    }
    total += rows.length;
  }
}
