import "server-only";
import { and, asc, desc, eq, isNull, or, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import {
  activityLog,
  events,
  expensePayers,
  expenseShares,
  itemAssignments,
  payments,
  participants,
  paymentMethods,
} from "@/db/schema";
import { DomainError } from "../errors";
import { generateToken, hashToken, isTokenFormat } from "../tokens";
import {
  boundTransaction,
  diffFields,
  withEventWrite,
  type Executor,
  type LogEntry,
  type WriteContext,
} from "./write";
import { assertLifetimeCapacity } from "./lifetime";

export const MAX_FAMILIES_PER_EVENT = 50;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface FamilyInput {
  readonly name: string;
  readonly weight: number;
  readonly satispayId: string | null;
}

export interface EventInput {
  readonly name: string;
  readonly date: string;
}

export type EventRow = typeof events.$inferSelect;
export type EventStatus = EventRow["status"];

export interface ParticipantView {
  readonly id: string;
  readonly name: string;
  readonly weight: number;
  readonly sortOrder: number;
  readonly satispayId: string | null;
}

export interface EventSnapshot {
  readonly event: Omit<EventRow, "tokenHash">;
  readonly participants: readonly ParticipantView[];
}

export type ActivityRow = typeof activityLog.$inferSelect;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

/** A family referenced by any expense (even deleted, since it can be restored) cannot be removed. */
async function isParticipantReferenced(tx: Executor, participantId: string): Promise<boolean> {
  const lookups = await Promise.all([
    tx
      .select({ id: expensePayers.expenseId })
      .from(expensePayers)
      .where(eq(expensePayers.participantId, participantId))
      .limit(1),
    tx
      .select({ id: expenseShares.expenseId })
      .from(expenseShares)
      .where(eq(expenseShares.participantId, participantId))
      .limit(1),
    tx
      .select({ id: itemAssignments.itemId })
      .from(itemAssignments)
      .where(eq(itemAssignments.participantId, participantId))
      .limit(1),
    tx
      .select({ id: payments.id })
      .from(payments)
      // Unticked payments are gone for good (no restore), so only live ones count.
      .where(
        and(
          isNull(payments.deletedAt),
          or(
            eq(payments.fromParticipant, participantId),
            eq(payments.toParticipant, participantId),
          ),
        ),
      )
      .limit(1),
  ]);
  return lookups.some((rows) => rows.length > 0);
}

export async function createEvent(
  db: Database,
  input: EventInput & { readonly family: FamilyInput },
): Promise<{ token: string; eventId: string; participantId: string }> {
  const token = generateToken();
  return db.transaction(async (tx) => {
    await boundTransaction(tx);
    const [event] = await tx
      .insert(events)
      .values({ tokenHash: hashToken(token), name: input.name, date: input.date, revision: 1 })
      .returning({ id: events.id });
    const eventId = event!.id;
    const participantId = await insertParticipant(tx, eventId, input.family, 0);
    await tx.insert(activityLog).values([
      {
        eventId,
        actorParticipant: participantId,
        action: "create",
        entityType: "event",
        entityId: eventId,
        diff: { name: input.name },
      },
      {
        eventId,
        actorParticipant: participantId,
        action: "create",
        entityType: "participant",
        entityId: participantId,
        diff: { name: input.family.name },
      },
    ]);
    return { token, eventId, participantId };
  });
}

/** Looks an event up by its secret token. Only the hash is compared, through a unique index. */
export async function findEventByToken(db: Executor, token: string): Promise<EventRow | null> {
  if (!isTokenFormat(token)) return null;
  const [event] = await db
    .select()
    .from(events)
    .where(eq(events.tokenHash, hashToken(token)));
  return event ?? null;
}

export async function getRevision(db: Executor, eventId: string): Promise<number> {
  const [row] = await db
    .select({ revision: events.revision })
    .from(events)
    .where(eq(events.id, eventId));
  if (!row) throw new DomainError("not_found", "event not found");
  return row.revision;
}

export async function listParticipants(db: Executor, eventId: string): Promise<ParticipantView[]> {
  return db
    .select({
      id: participants.id,
      name: participants.name,
      weight: participants.weight,
      sortOrder: participants.sortOrder,
      satispayId: paymentMethods.value,
    })
    .from(participants)
    .leftJoin(
      paymentMethods,
      and(eq(paymentMethods.participantId, participants.id), eq(paymentMethods.kind, "satispay")),
    )
    .where(and(eq(participants.eventId, eventId), isNull(participants.deletedAt)))
    .orderBy(asc(participants.sortOrder), asc(participants.id));
}

function omitTokenHash(event: EventRow): Omit<EventRow, "tokenHash"> {
  return Object.fromEntries(Object.entries(event).filter(([key]) => key !== "tokenHash")) as Omit<
    EventRow,
    "tokenHash"
  >;
}

export async function getEventSnapshot(db: Executor, eventId: string): Promise<EventSnapshot> {
  const [event] = await db.select().from(events).where(eq(events.id, eventId));
  if (!event) throw new DomainError("not_found", "event not found");
  return snapshotOf(db, event);
}

/** Snapshot for an event row the caller already loaded: one query instead of two. */
export async function snapshotOf(db: Executor, event: EventRow): Promise<EventSnapshot> {
  return {
    event: omitTokenHash(event),
    participants: await listParticipants(db, event.id),
  };
}

export async function updateEvent(
  db: Database,
  ctx: WriteContext,
  input: EventInput,
): Promise<void> {
  await withEventWrite(db, ctx, async (tx) => {
    const [current] = await tx.select().from(events).where(eq(events.id, ctx.eventId));
    const diff = diffFields(
      { name: current!.name, date: current!.date },
      { name: input.name, date: input.date },
    );
    if (Object.keys(diff).length === 0) return { result: undefined, log: [] };
    await tx
      .update(events)
      .set({ name: input.name, date: input.date })
      .where(eq(events.id, ctx.eventId));
    return {
      result: undefined,
      log: [{ action: "update", entityType: "event", entityId: ctx.eventId, diff }],
    };
  });
}

async function assertNameAvailable(tx: Executor, eventId: string, name: string, exceptId?: string) {
  const rows = await tx
    .select({ id: participants.id })
    .from(participants)
    .where(
      and(
        eq(participants.eventId, eventId),
        isNull(participants.deletedAt),
        sql`lower(${participants.name}) = lower(${name})`,
      ),
    );
  if (rows.some((row) => row.id !== exceptId)) {
    throw new DomainError("duplicate_name", "a family with this name already exists");
  }
}

async function insertParticipant(
  tx: Executor,
  eventId: string,
  family: FamilyInput,
  sortOrder: number,
) {
  const [row] = await tx
    .insert(participants)
    .values({ eventId, name: family.name, weight: family.weight, sortOrder })
    .returning({ id: participants.id });
  if (family.satispayId) {
    await tx
      .insert(paymentMethods)
      .values({ participantId: row!.id, kind: "satispay", value: family.satispayId });
  }
  return row!.id;
}

const normalize = (family: FamilyInput): FamilyInput => ({ ...family, name: family.name.trim() });

export async function addParticipant(
  db: Database,
  ctx: WriteContext,
  input: FamilyInput,
  { selfRegistration = false }: { readonly selfRegistration?: boolean } = {},
): Promise<{ id: string; sortOrder: number }> {
  const family = normalize(input);
  return withEventWrite(db, ctx, async (tx) => {
    const [stats] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(participants)
      .where(and(eq(participants.eventId, ctx.eventId), isNull(participants.deletedAt)));
    if ((stats?.count ?? 0) >= MAX_FAMILIES_PER_EVENT) {
      throw new DomainError("limit_reached", "too many families", {
        limit: MAX_FAMILIES_PER_EVENT,
      });
    }
    await assertLifetimeCapacity(tx, "participants", ctx.eventId);
    await assertNameAvailable(tx, ctx.eventId, family.name);
    const [{ nextOrder } = { nextOrder: 0 }] = await tx
      .select({ nextOrder: sql<number>`coalesce(max(${participants.sortOrder}), -1)::int + 1` })
      .from(participants)
      .where(eq(participants.eventId, ctx.eventId));
    const id = await insertParticipant(tx, ctx.eventId, family, nextOrder);
    const log: LogEntry[] = [
      { action: "create", entityType: "participant", entityId: id, diff: { name: family.name } },
    ];
    return {
      result: { id, sortOrder: nextOrder },
      log,
      ...(selfRegistration ? { actorOverride: id } : {}),
    };
  });
}

async function loadParticipant(tx: Executor, eventId: string, participantId: string) {
  if (!isUuid(participantId)) throw new DomainError("not_found", "family not found");
  const [row] = (await listParticipants(tx, eventId)).filter((p) => p.id === participantId);
  if (!row) throw new DomainError("not_found", "family not found");
  return row;
}

export async function updateParticipant(
  db: Database,
  ctx: WriteContext,
  participantId: string,
  input: FamilyInput,
): Promise<void> {
  const family = normalize(input);
  await withEventWrite(db, ctx, async (tx) => {
    const current = await loadParticipant(tx, ctx.eventId, participantId);
    await assertNameAvailable(tx, ctx.eventId, family.name, participantId);
    const diff = diffFields(
      { name: current.name, weight: current.weight, satispay: current.satispayId },
      { name: family.name, weight: family.weight, satispay: family.satispayId },
    );
    if (Object.keys(diff).length === 0) return { result: undefined, log: [] };

    await tx
      .update(participants)
      .set({ name: family.name, weight: family.weight })
      .where(eq(participants.id, participantId));
    await tx
      .delete(paymentMethods)
      .where(
        and(eq(paymentMethods.participantId, participantId), eq(paymentMethods.kind, "satispay")),
      );
    if (family.satispayId) {
      await tx
        .insert(paymentMethods)
        .values({ participantId, kind: "satispay", value: family.satispayId });
    }
    return {
      result: undefined,
      log: [{ action: "update", entityType: "participant", entityId: participantId, diff }],
    };
  });
}

export async function removeParticipant(
  db: Database,
  ctx: WriteContext,
  participantId: string,
): Promise<void> {
  await withEventWrite(db, ctx, async (tx) => {
    const current = await loadParticipant(tx, ctx.eventId, participantId);
    if (await isParticipantReferenced(tx, participantId)) {
      throw new DomainError("participant_in_use", "family appears in expenses or payments");
    }
    await tx
      .update(participants)
      .set({ deletedAt: sql`now()` })
      .where(eq(participants.id, participantId));
    return {
      result: undefined,
      log: [
        {
          action: "delete",
          entityType: "participant",
          entityId: participantId,
          diff: { name: current.name },
        },
      ],
    };
  });
}

export async function listActivity(
  db: Executor,
  eventId: string,
  limit = 100,
): Promise<ActivityRow[]> {
  return db
    .select()
    .from(activityLog)
    .where(eq(activityLog.eventId, eventId))
    .orderBy(desc(activityLog.id))
    .limit(limit);
}
