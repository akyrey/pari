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

export const expenses = pgTable(
  "expenses",
  {
    id: uuid().primaryKey().defaultRandom(),
    eventId: uuid()
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    title: text().notNull(),
    date: date({ mode: "string" }).notNull(),
    totalCents: bigint({ mode: "number" }).notNull(),
    splitMode: text({ enum: ["equal", "exact", "itemized"] }).notNull(),
    equalBasis: text({ enum: ["per_family", "per_head"] }),
    version: integer().notNull().default(1),
    createdBy: uuid().references(() => participants.id),
    ...timestamps,
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    index("expenses_event_idx").on(t.eventId),
    check("expenses_total_check", sql`${t.totalCents} > 0`),
    check("expenses_split_mode_check", sql`${t.splitMode} in ('equal', 'exact', 'itemized')`),
    check(
      "expenses_equal_basis_check",
      sql`(${t.splitMode} = 'equal') = (${t.equalBasis} is not null) and (${t.equalBasis} is null or ${t.equalBasis} in ('per_family', 'per_head'))`,
    ),
  ],
);

export const expensePayers = pgTable(
  "expense_payers",
  {
    expenseId: uuid()
      .notNull()
      .references(() => expenses.id, { onDelete: "cascade" }),
    participantId: uuid()
      .notNull()
      .references(() => participants.id),
    amountCents: bigint({ mode: "number" }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.expenseId, t.participantId] }),
    index("expense_payers_participant_idx").on(t.participantId),
    check("expense_payers_amount_check", sql`${t.amountCents} > 0`),
  ],
);

/** equal: the included set (amount null); exact: the amounts. */
export const expenseShares = pgTable(
  "expense_shares",
  {
    expenseId: uuid()
      .notNull()
      .references(() => expenses.id, { onDelete: "cascade" }),
    participantId: uuid()
      .notNull()
      .references(() => participants.id),
    amountCents: bigint({ mode: "number" }),
  },
  (t) => [
    primaryKey({ columns: [t.expenseId, t.participantId] }),
    index("expense_shares_participant_idx").on(t.participantId),
  ],
);

export const expenseItems = pgTable(
  "expense_items",
  {
    id: uuid().primaryKey().defaultRandom(),
    expenseId: uuid()
      .notNull()
      .references(() => expenses.id, { onDelete: "cascade" }),
    label: text().notNull(),
    quantity: integer().notNull(),
    unitPriceCents: bigint({ mode: "number" }).notNull(),
    sortOrder: integer().notNull(),
  },
  (t) => [
    index("expense_items_expense_idx").on(t.expenseId),
    check("expense_items_quantity_check", sql`${t.quantity} >= 1`),
    check("expense_items_price_check", sql`${t.unitPriceCents} >= 0`),
  ],
);

export const itemAssignments = pgTable(
  "item_assignments",
  {
    itemId: uuid()
      .notNull()
      .references(() => expenseItems.id, { onDelete: "cascade" }),
    participantId: uuid()
      .notNull()
      .references(() => participants.id),
  },
  (t) => [
    primaryKey({ columns: [t.itemId, t.participantId] }),
    index("item_assignments_participant_idx").on(t.participantId),
  ],
);

export const expenseExtras = pgTable(
  "expense_extras",
  {
    id: uuid().primaryKey().defaultRandom(),
    expenseId: uuid()
      .notNull()
      .references(() => expenses.id, { onDelete: "cascade" }),
    label: text().notNull(),
    amountCents: bigint({ mode: "number" }).notNull(),
    distribution: text({ enum: ["proportional", "equal"] }).notNull(),
    sortOrder: integer().notNull().default(0),
  },
  (t) => [
    index("expense_extras_expense_idx").on(t.expenseId),
    check("expense_extras_distribution_check", sql`${t.distribution} in ('proportional', 'equal')`),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid().primaryKey().defaultRandom(),
    eventId: uuid()
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    fromParticipant: uuid()
      .notNull()
      .references(() => participants.id),
    toParticipant: uuid()
      .notNull()
      .references(() => participants.id),
    amountCents: bigint({ mode: "number" }).notNull(),
    createdBy: uuid().references(() => participants.id),
    ...timestamps,
    deletedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    index("payments_event_idx").on(t.eventId),
    index("payments_from_idx").on(t.fromParticipant),
    index("payments_to_idx").on(t.toParticipant),
    check("payments_amount_check", sql`${t.amountCents} > 0`),
    check("payments_distinct_check", sql`${t.fromParticipant} <> ${t.toParticipant}`),
  ],
);

export const attachments = pgTable(
  "attachments",
  {
    id: uuid().primaryKey().defaultRandom(),
    eventId: uuid()
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    expenseId: uuid()
      .notNull()
      .references(() => expenses.id, { onDelete: "cascade" }),
    storagePath: text().notNull(),
    mime: text({ enum: ["image/webp", "image/jpeg", "application/pdf"] }).notNull(),
    sizeBytes: integer().notNull(),
    status: text({ enum: ["pending", "ready"] })
      .notNull()
      .default("pending"),
    ...timestamps,
    deletedAt: timestamp({ withTimezone: true }),
    /** Set once the stored object has been removed by the cleanup job. */
    purgedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    index("attachments_expense_idx").on(t.expenseId),
    index("attachments_event_idx").on(t.eventId),
    uniqueIndex("attachments_storage_path_idx").on(t.storagePath),
    check("attachments_size_check", sql`${t.sizeBytes} > 0`),
  ],
);
