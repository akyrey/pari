import { allocate } from "./allocate";
import { assertCents, MAX_CENTS, sumCents, type Cents } from "./cents";
import { MoneyError } from "./errors";
import { indexParticipants, resolveParticipants, type ParticipantIndex } from "./participants";
import type {
  EqualExpense,
  ExactExpense,
  Expense,
  ItemizedExpense,
  Participant,
  ParticipantId,
  Shares,
} from "./types";

export const MAX_QUANTITY = 1000;

export interface ItemLine {
  readonly itemId: string;
  readonly label: string;
  readonly shareCents: Cents;
}

export interface ExtraLine {
  readonly extraId: string;
  readonly label: string;
  readonly shareCents: Cents;
}

export interface ItemizedLines {
  readonly items: readonly ItemLine[];
  readonly extras: readonly ExtraLine[];
}

export interface ItemizedBreakdown {
  readonly shares: Shares;
  readonly lines: ReadonlyMap<ParticipantId, ItemizedLines>;
}

function assertPositiveTotal(totalCents: Cents): void {
  assertCents(totalCents, "total");
  if (totalCents <= 0) throw new MoneyError("non_positive_total", "the total must be positive");
}

function equalShares(expense: EqualExpense, index: ParticipantIndex): Shares {
  assertPositiveTotal(expense.totalCents);
  const included = resolveParticipants(expense.included, index);
  const weights = included.map((p) => (expense.basis === "per_head" ? p.weight : 1));
  const amounts = allocate(expense.totalCents, weights);
  return new Map(included.map((p, i) => [p.id, amounts[i]!]));
}

function exactShares(expense: ExactExpense, index: ParticipantIndex): Shares {
  assertPositiveTotal(expense.totalCents);
  const ordered = resolveParticipants(
    expense.shares.map((s) => s.participantId),
    index,
  );
  const byId = new Map(expense.shares.map((s) => [s.participantId, s.amountCents]));
  for (const amount of byId.values()) {
    assertCents(amount, "share");
    if (amount < 0) throw new MoneyError("invalid_amount", "shares must not be negative");
  }
  const sum = sumCents(byId.values());
  if (sum !== expense.totalCents) {
    throw new MoneyError("exact_mismatch", "amounts must add up to the total", {
      differenceCents: expense.totalCents - sum,
    });
  }
  return new Map(ordered.map((p) => [p.id, byId.get(p.id)!]));
}

function itemTotal(item: ItemizedExpense["items"][number]): Cents {
  if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_QUANTITY) {
    throw new MoneyError("invalid_item", "quantity must be a whole number ≥ 1", {
      itemId: item.id,
    });
  }
  assertCents(item.unitPriceCents, "unit price");
  if (item.unitPriceCents < 0) {
    throw new MoneyError("invalid_item", "unit price must not be negative", { itemId: item.id });
  }
  const total = item.quantity * item.unitPriceCents;
  if (total > MAX_CENTS)
    throw new MoneyError("invalid_item", "item total too large", { itemId: item.id });
  return total;
}

/** Derived total of an itemized expense: Σ item totals + Σ extras. */
export function itemizedTotal(expense: Pick<ItemizedExpense, "items" | "extras">): Cents {
  const extras = expense.extras.map((extra) => {
    assertCents(extra.amountCents, "extra");
    return extra.amountCents;
  });
  const total = sumCents(expense.items.map(itemTotal)) + sumCents(extras);
  assertCents(Math.abs(total), "itemized total");
  return total;
}

interface MutableLines {
  items: ItemLine[];
  extras: ExtraLine[];
}

/** Per-family item and extra lines of an itemized expense, plus the resulting shares. */
export function computeItemizedBreakdown(
  expense: ItemizedExpense,
  participants: readonly Participant[],
): ItemizedBreakdown {
  const index = indexParticipants(participants);
  if (expense.items.length === 0)
    throw new MoneyError("invalid_item", "at least one item is required");
  const derived = itemizedTotal(expense);
  if (derived <= 0) throw new MoneyError("non_positive_total", "the total must be positive");
  if (derived !== expense.totalCents) {
    throw new MoneyError("total_mismatch", "the total must equal items plus extras", { derived });
  }

  const lines = new Map<ParticipantId, MutableLines>();
  const linesOf = (id: ParticipantId) => {
    const existing = lines.get(id);
    if (existing) return existing;
    const created: MutableLines = { items: [], extras: [] };
    lines.set(id, created);
    return created;
  };
  const subtotals = new Map<ParticipantId, Cents>();

  for (const item of expense.items) {
    if (item.assignees.length === 0) {
      throw new MoneyError("item_unassigned", "every item needs at least one family", {
        itemId: item.id,
      });
    }
    const assignees = resolveParticipants(item.assignees, index);
    const amounts = allocate(
      itemTotal(item),
      assignees.map(() => 1),
    );
    assignees.forEach((p, i) => {
      linesOf(p.id).items.push({ itemId: item.id, label: item.label, shareCents: amounts[i]! });
      subtotals.set(p.id, (subtotals.get(p.id) ?? 0) + amounts[i]!);
    });
  }

  const withItems = [...index.values()].filter((p) => subtotals.has(p.id));
  const allSubtotalsZero = withItems.every((p) => subtotals.get(p.id) === 0);
  for (const extra of expense.extras) {
    const proportional = extra.distribution === "proportional" && !allSubtotalsZero;
    const weights = withItems.map((p) => (proportional ? subtotals.get(p.id)! : 1));
    const amounts = allocate(extra.amountCents, weights);
    withItems.forEach((p, i) => {
      linesOf(p.id).extras.push({ extraId: extra.id, label: extra.label, shareCents: amounts[i]! });
    });
  }

  const shares = new Map<ParticipantId, Cents>();
  for (const p of withItems) {
    const entry = lines.get(p.id)!;
    const share = sumCents([...entry.items, ...entry.extras].map((l) => l.shareCents));
    if (share < 0)
      throw new MoneyError("negative_share", "a family's share would be negative", { id: p.id });
    shares.set(p.id, share);
  }
  return { shares, lines };
}

/** What each family owes for one expense. Invariant: Σ shares = expense total. */
export function computeShares(expense: Expense, participants: readonly Participant[]): Shares {
  switch (expense.splitMode) {
    case "equal":
      return equalShares(expense, indexParticipants(participants));
    case "exact":
      return exactShares(expense, indexParticipants(participants));
    case "itemized":
      return computeItemizedBreakdown(expense, participants).shares;
  }
}
