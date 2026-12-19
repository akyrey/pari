/** Expense input contract shared by the editor (client) and server actions. */
import { z } from "zod";
import { MAX_CENTS } from "@/lib/money/cents";
import { itemizedTotal } from "@/lib/money/shares";
import type { Expense } from "@/lib/money/types";
import { isoDateSchema } from "@/lib/validation/date";

export const MAX_ITEMS_PER_EXPENSE = 100;
export const MAX_EXTRAS_PER_EXPENSE = 10;
export const MAX_EXPENSE_TITLE = 80;
const MAX_FAMILIES = 50;

const participantId = z.uuid();
const cents = z.number().int().min(-MAX_CENTS).max(MAX_CENTS);
const positiveCents = cents.min(1);

const base = z.object({
  title: z.string().trim().min(1, "required").max(MAX_EXPENSE_TITLE, "too_long"),
  date: isoDateSchema,
  payers: z
    .array(z.object({ participantId, amountCents: positiveCents }))
    .min(1, "payers_required")
    .max(MAX_FAMILIES),
});

const equalInput = base.extend({
  splitMode: z.literal("equal"),
  totalCents: positiveCents,
  basis: z.enum(["per_family", "per_head"]),
  included: z.array(participantId).min(1, "no_participants").max(MAX_FAMILIES),
});

const exactInput = base.extend({
  splitMode: z.literal("exact"),
  totalCents: positiveCents,
  shares: z.array(z.object({ participantId, amountCents: cents.min(0) })).max(MAX_FAMILIES),
});

const itemizedInput = base.extend({
  splitMode: z.literal("itemized"),
  items: z
    .array(
      z.object({
        label: z.string().trim().min(1, "required").max(60, "too_long"),
        quantity: z.number().int().min(1).max(1000),
        unitPriceCents: cents.min(0),
        assignees: z.array(participantId).min(1, "item_unassigned").max(MAX_FAMILIES),
      }),
    )
    .min(1, "invalid_item")
    .max(MAX_ITEMS_PER_EXPENSE, "limit_reached"),
  extras: z
    .array(
      z.object({
        label: z.string().trim().min(1, "required").max(40, "too_long"),
        amountCents: cents,
        distribution: z.enum(["proportional", "equal"]),
      }),
    )
    .max(MAX_EXTRAS_PER_EXPENSE, "limit_reached"),
});

export const expenseInputSchema = z.discriminatedUnion("splitMode", [
  equalInput,
  exactInput,
  itemizedInput,
]);
export type ExpenseInput = z.infer<typeof expenseInputSchema>;

/** The money-engine view of validated input (item/extra ids are positional). */
export function toEngineExpense(input: ExpenseInput, id: string): Expense {
  const common = { id, title: input.title, payers: input.payers };
  switch (input.splitMode) {
    case "equal":
      return {
        ...common,
        splitMode: "equal",
        totalCents: input.totalCents,
        basis: input.basis,
        included: input.included,
      };
    case "exact":
      return { ...common, splitMode: "exact", totalCents: input.totalCents, shares: input.shares };
    case "itemized": {
      const items = input.items.map((item, index) => ({ ...item, id: `item-${index}` }));
      const extras = input.extras.map((extra, index) => ({ ...extra, id: `extra-${index}` }));
      return {
        ...common,
        splitMode: "itemized",
        items,
        extras,
        totalCents: itemizedTotal({ items, extras }),
      };
    }
  }
}
