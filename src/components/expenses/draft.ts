/**
 * Editable expense draft (strings as typed) and its conversion to the validated input contract.
 * Pure functions so the editor's behaviour is unit-tested without rendering.
 */
import type { EventParticipant } from "@/components/event/event-context";
import type { ExpenseInput } from "@/lib/expenses/input";
import { parseEuroInput } from "@/lib/format/money-format";
import type { Cents } from "@/lib/money/cents";
import { MoneyError } from "@/lib/money/errors";
import { computeShares, itemizedTotal, MAX_QUANTITY } from "@/lib/money/shares";
import type { EqualBasis, Expense, ExtraDistribution, Shares, SplitMode } from "@/lib/money/types";

export interface PayerDraft {
  readonly participantId: string;
  readonly amount: string;
}

export interface ItemDraft {
  readonly key: string;
  readonly label: string;
  readonly quantity: string;
  readonly unitPrice: string;
  readonly assignees: readonly string[];
}

export interface ExtraDraft {
  readonly key: string;
  readonly label: string;
  readonly amount: string;
  readonly distribution: ExtraDistribution;
}

export interface ExpenseDraft {
  readonly title: string;
  readonly date: string;
  readonly splitMode: SplitMode;
  /** Typed total for equal/exact; itemized totals are derived. */
  readonly total: string;
  /** With exactly one payer the amount is implicit (the whole total). */
  readonly payers: readonly PayerDraft[];
  readonly basis: EqualBasis;
  readonly included: readonly string[];
  readonly exact: Readonly<Record<string, string>>;
  readonly items: readonly ItemDraft[];
  readonly extras: readonly ExtraDraft[];
}

let keyCounter = 0;
const nextKey = () => `k${Date.now().toString(36)}${(keyCounter++).toString(36)}`;

export function newItem(assignees: readonly string[]): ItemDraft {
  return { key: nextKey(), label: "", quantity: "1", unitPrice: "", assignees };
}

export function newExtra(label = "", distribution: ExtraDistribution = "proportional"): ExtraDraft {
  return { key: nextKey(), label, amount: "", distribution };
}

export function emptyDraft(
  participants: readonly EventParticipant[],
  meId: string | null,
  date: string,
): ExpenseDraft {
  const everyone = participants.map((p) => p.id);
  return {
    title: "",
    date,
    splitMode: "equal",
    total: "",
    payers: meId ? [{ participantId: meId, amount: "" }] : [],
    basis: "per_family",
    included: everyone,
    exact: {},
    items: [newItem(meId ? [meId] : [])],
    extras: [],
  };
}

/** Cents → editable string with a decimal comma ("17,00"). */
export function centsToInput(cents: Cents): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")}`;
}

export function draftFromRecord(
  expense: Expense,
  date: string,
  participants: readonly EventParticipant[],
): ExpenseDraft {
  const base = {
    ...emptyDraft(participants, null, date),
    title: expense.title,
    splitMode: expense.splitMode,
    total: centsToInput(expense.totalCents),
    payers: expense.payers.map((p) => ({
      participantId: p.participantId,
      amount: centsToInput(p.amountCents),
    })),
  };
  switch (expense.splitMode) {
    case "equal":
      return { ...base, basis: expense.basis, included: expense.included };
    case "exact":
      return {
        ...base,
        exact: Object.fromEntries(
          expense.shares.map((s) => [s.participantId, centsToInput(s.amountCents)]),
        ),
      };
    case "itemized":
      return {
        ...base,
        items: expense.items.map((item) => ({
          key: nextKey(),
          label: item.label,
          quantity: String(item.quantity),
          unitPrice: centsToInput(item.unitPriceCents),
          assignees: item.assignees,
        })),
        extras: expense.extras.map((extra) => ({
          key: nextKey(),
          label: extra.label,
          amount: centsToInput(extra.amountCents),
          distribution: extra.distribution,
        })),
      };
  }
}

const QUANTITY_PATTERN = /^\d{1,4}$/;

const parseQuantity = (value: string): number | null => {
  const trimmed = value.trim();
  if (!QUANTITY_PATTERN.test(trimmed)) return null;
  const n = Number(trimmed);
  return n >= 1 && n <= MAX_QUANTITY ? n : null;
};

type ItemizedInput = Extract<ExpenseInput, { splitMode: "itemized" }>;

interface ParsedItems {
  readonly items: ItemizedInput["items"];
  readonly extras: ItemizedInput["extras"];
}

function parseItemized(draft: ExpenseDraft, errors: Record<string, string>): ParsedItems {
  const items = draft.items.map((item, index) => {
    const quantity = parseQuantity(item.quantity);
    const unitPriceCents = parseEuroInput(item.unitPrice);
    if (!item.label.trim()) errors[`item.${index}.label`] = "required";
    if (quantity === null) errors[`item.${index}.quantity`] = "invalid_item";
    if (unitPriceCents === null) errors[`item.${index}.unitPrice`] = "invalid_amount";
    if (item.assignees.length === 0) errors[`item.${index}.assignees`] = "item_unassigned";
    return {
      label: item.label,
      quantity: quantity ?? 1,
      unitPriceCents: unitPriceCents ?? 0,
      assignees: [...item.assignees],
    };
  });
  const extras = draft.extras.map((extra, index) => {
    const amountCents = parseEuroInput(extra.amount, { allowNegative: true });
    if (!extra.label.trim()) errors[`extra.${index}.label`] = "required";
    if (amountCents === null) errors[`extra.${index}.amount`] = "invalid_amount";
    return { label: extra.label, amountCents: amountCents ?? 0, distribution: extra.distribution };
  });
  return { items, extras };
}

/** Total in cents as currently typed (or derived), or null while incomplete. */
export function draftTotalCents(draft: ExpenseDraft): Cents | null {
  if (draft.splitMode !== "itemized") return parseEuroInput(draft.total);
  const errors: Record<string, string> = {};
  const { items, extras } = parseItemized(draft, errors);
  const numeric = Object.keys(errors).filter(
    (key) => !key.endsWith(".label") && !key.endsWith(".assignees"),
  );
  if (numeric.length > 0) return null;
  return itemizedTotal({
    items: items.map((item, i) => ({ ...item, id: `${i}` })),
    extras: extras.map((extra, i) => ({ ...extra, id: `${i}` })),
  });
}

function parsePayers(
  draft: ExpenseDraft,
  totalCents: Cents | null,
  errors: Record<string, string>,
) {
  if (draft.payers.length === 0) {
    errors.payers = "payers_required";
    return [];
  }
  if (draft.payers.length === 1) {
    return [{ participantId: draft.payers[0]!.participantId, amountCents: totalCents ?? 0 }];
  }
  return draft.payers.map((payer) => {
    const amountCents = parseEuroInput(payer.amount);
    if (amountCents === null || amountCents <= 0)
      errors[`payer.${payer.participantId}`] = "invalid_amount";
    return { participantId: payer.participantId, amountCents: amountCents ?? 0 };
  });
}

export type BuildResult =
  { ok: true; input: ExpenseInput } | { ok: false; errors: Record<string, string> };

/** Converts the draft into the validated input contract, collecting per-field errors. */
export function buildInput(draft: ExpenseDraft): BuildResult {
  const errors: Record<string, string> = {};
  const common = { title: draft.title.trim(), date: draft.date };
  if (!common.title) errors.title = "required";

  if (draft.splitMode === "itemized") {
    const { items, extras } = parseItemized(draft, errors);
    const totalCents = draftTotalCents(draft);
    const payers = parsePayers(draft, totalCents, errors);
    if (Object.keys(errors).length > 0) return { ok: false, errors };
    return { ok: true, input: { ...common, splitMode: "itemized", items, extras, payers } };
  }

  const totalCents = parseEuroInput(draft.total);
  if (totalCents === null || totalCents <= 0) errors.total = "invalid_amount";
  const payers = parsePayers(draft, totalCents, errors);

  if (draft.splitMode === "equal") {
    if (Object.keys(errors).length > 0) return { ok: false, errors };
    return {
      ok: true,
      input: {
        ...common,
        splitMode: "equal",
        totalCents: totalCents!,
        basis: draft.basis,
        included: [...draft.included],
        payers,
      },
    };
  }

  const shares = Object.entries(draft.exact).flatMap(([participantId, value]) => {
    if (!value.trim()) return [];
    const amountCents = parseEuroInput(value);
    if (amountCents === null) {
      errors[`exact.${participantId}`] = "invalid_amount";
      return [];
    }
    return [{ participantId, amountCents }];
  });
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    input: { ...common, splitMode: "exact", totalCents: totalCents!, shares, payers },
  };
}

export interface Preview {
  readonly shares?: Shares;
  readonly error?: string;
  readonly details?: Readonly<Record<string, unknown>>;
}

/** Live share preview with the shared engine; payers and title are not needed for it. */
export function previewShares(
  draft: ExpenseDraft,
  participants: readonly EventParticipant[],
): Preview {
  const preview = buildInput({
    ...draft,
    title: draft.title || "preview",
    payers: [{ participantId: participants[0]?.id ?? "x", amount: "" }],
    items: draft.items.map((item) => ({ ...item, label: item.label || "item" })),
    extras: draft.extras.map((extra) => ({ ...extra, label: extra.label || "extra" })),
  });
  if (!preview.ok) {
    const blocking = Object.keys(preview.errors).filter((key) => !key.endsWith(".assignees"));
    if (blocking.length > 0) return {};
  }
  const input = preview.ok ? preview.input : null;
  if (!input) return {};
  const expense: Expense =
    input.splitMode === "itemized"
      ? {
          id: "preview",
          title: input.title,
          payers: [],
          splitMode: "itemized",
          items: input.items.map((item, i) => ({ ...item, id: `${i}` })),
          extras: input.extras.map((extra, i) => ({ ...extra, id: `${i}` })),
          totalCents: draftTotalCents(draft) ?? 0,
        }
      : input.splitMode === "equal"
        ? {
            id: "preview",
            title: input.title,
            payers: [],
            splitMode: "equal",
            totalCents: input.totalCents,
            basis: input.basis,
            included: input.included,
          }
        : {
            id: "preview",
            title: input.title,
            payers: [],
            splitMode: "exact",
            totalCents: input.totalCents,
            shares: input.shares,
          };
  try {
    return { shares: computeShares(expense, participants) };
  } catch (error) {
    if (error instanceof MoneyError) {
      const hasDetails = Object.keys(error.details).length > 0;
      return { error: error.code, ...(hasDetails ? { details: error.details } : {}) };
    }
    throw error;
  }
}

const ERROR_CODE = /^[a-z_]+$/;

/** Rewrites one server input path (e.g. `items.2.unitPriceCents`) into its draft field key. */
function draftKeyFor(path: string, draft: ExpenseDraft): string | null {
  const [head, index, field] = path.split(".");
  const at = Number(index);
  if (path === "title" || path === "date") return path;
  if (path === "totalCents") return "total";
  if (head === "items" && field) return `item.${at}.${field.replace(/Cents$/, "")}`;
  if (head === "extras" && field) return `extra.${at}.${field.replace(/Cents$/, "")}`;
  if (head === "payers") {
    const payer = draft.payers[at];
    return payer ? `payer.${payer.participantId}` : "payers";
  }
  if (head === "shares") {
    const participantId = Object.keys(draft.exact).filter((id) => draft.exact[id]?.trim())[at];
    return participantId ? `exact.${participantId}` : null;
  }
  return null;
}

/** Maps zod field errors returned by a server action onto the editor's field keys. */
export function mapServerErrors(
  fieldErrors: Readonly<Record<string, string>> | undefined,
  draft: ExpenseDraft,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(fieldErrors ?? {}).flatMap(([path, message]) => {
      const key = draftKeyFor(path, draft);
      if (!key) return [];
      return [[key, ERROR_CODE.test(message) ? message : "invalid_input"]];
    }),
  );
}
