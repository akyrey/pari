import type { Cents } from "./cents";

export type ParticipantId = string;

/** A family. `sortOrder` (then `id`) is the stable key used for cent tie-breaks. */
export interface Participant {
  readonly id: ParticipantId;
  readonly name: string;
  readonly weight: number;
  readonly sortOrder: number;
}

export interface Payer {
  readonly participantId: ParticipantId;
  readonly amountCents: Cents;
}

export type EqualBasis = "per_family" | "per_head";
export type ExtraDistribution = "proportional" | "equal";

interface ExpenseBase {
  readonly id: string;
  readonly title: string;
  readonly totalCents: Cents;
  readonly payers: readonly Payer[];
  readonly deletedAt?: Date | string | null;
}

export interface EqualExpense extends ExpenseBase {
  readonly splitMode: "equal";
  readonly basis: EqualBasis;
  readonly included: readonly ParticipantId[];
}

export interface ExactShare {
  readonly participantId: ParticipantId;
  readonly amountCents: Cents;
}

export interface ExactExpense extends ExpenseBase {
  readonly splitMode: "exact";
  readonly shares: readonly ExactShare[];
}

export interface Item {
  readonly id: string;
  readonly label: string;
  readonly quantity: number;
  readonly unitPriceCents: Cents;
  readonly assignees: readonly ParticipantId[];
}

export interface Extra {
  readonly id: string;
  readonly label: string;
  /** Negative for discounts. */
  readonly amountCents: Cents;
  readonly distribution: ExtraDistribution;
}

export interface ItemizedExpense extends ExpenseBase {
  readonly splitMode: "itemized";
  readonly items: readonly Item[];
  readonly extras: readonly Extra[];
}

export type Expense = EqualExpense | ExactExpense | ItemizedExpense;
export type SplitMode = Expense["splitMode"];

export interface Payment {
  readonly id: string;
  readonly fromParticipantId: ParticipantId;
  readonly toParticipantId: ParticipantId;
  readonly amountCents: Cents;
  readonly deletedAt?: Date | string | null;
}

export interface Transfer {
  readonly fromParticipantId: ParticipantId;
  readonly toParticipantId: ParticipantId;
  readonly amountCents: Cents;
}

export type Shares = ReadonlyMap<ParticipantId, Cents>;
export type Balances = ReadonlyMap<ParticipantId, Cents>;
