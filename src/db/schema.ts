import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Uint8Array; driverData: Uint8Array }>({
  dataType: () => "bytea",
  toDriver: (value) => Buffer.from(value),
  fromDriver: (value) => new Uint8Array(value),
});

const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
};

export const events = pgTable(
  "events",
  {
    id: uuid().primaryKey().defaultRandom(),
    tokenHash: bytea().notNull(),
    name: text().notNull(),
    date: date({ mode: "string" }).notNull(),
    status: text({ enum: ["open", "settled", "archived"] })
      .notNull()
      .default("open"),
    revision: bigint({ mode: "number" }).notNull().default(0),
    ...timestamps,
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("events_token_hash_key").on(t.tokenHash),
    check("events_status_check", sql`${t.status} in ('open', 'settled', 'archived')`),
  ],
);

export const participants = pgTable(
  "participants",
  {
    id: uuid().primaryKey().defaultRandom(),
    eventId: uuid()
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    name: text().notNull(),
    weight: numeric({ precision: 4, scale: 1, mode: "number" }).notNull().default(1),
    /** Future accounts (SPEC §4). */
    userId: uuid(),
    sortOrder: integer().notNull(),
    ...timestamps,
    deletedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    uniqueIndex("participants_event_name_key")
      .on(t.eventId, sql`lower(${t.name})`)
      .where(sql`${t.deletedAt} is null`),
    index("participants_event_idx").on(t.eventId),
    check("participants_weight_check", sql`${t.weight} > 0 and ${t.weight} <= 20`),
  ],
);

export const paymentMethods = pgTable(
  "payment_methods",
  {
    id: uuid().primaryKey().defaultRandom(),
    participantId: uuid()
      .notNull()
      .references(() => participants.id, { onDelete: "cascade" }),
    kind: text({ enum: ["satispay"] }).notNull(),
    value: text().notNull(),
  },
  (t) => [
    uniqueIndex("payment_methods_participant_kind_key").on(t.participantId, t.kind),
    check("payment_methods_kind_check", sql`${t.kind} in ('satispay')`),
  ],
);

export const activityLog = pgTable(
  "activity_log",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    eventId: uuid()
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    actorParticipant: uuid(),
    action: text({ enum: ["create", "update", "delete", "restore"] }).notNull(),
    entityType: text({
      enum: ["event", "participant", "expense", "payment", "attachment"],
    }).notNull(),
    entityId: uuid().notNull(),
    diff: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    ...timestamps,
  },
  (t) => [index("activity_log_event_idx").on(t.eventId, t.id)],
);

export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text().notNull(),
    windowStart: timestamp({ withTimezone: true }).notNull(),
    count: integer().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })],
);
