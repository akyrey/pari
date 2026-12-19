import { isActive } from "./active";
import { computeBalances } from "./balances";
import type { Cents } from "./cents";
import { indexParticipants } from "./participants";
import { computeItemizedBreakdown, computeShares, type ExtraLine, type ItemLine } from "./shares";
import type { EqualBasis, Expense, Participant, ParticipantId, Payment, SplitMode } from "./types";

export interface ExpenseExplanation {
  readonly expenseId: string;
  readonly title: string;
  readonly splitMode: SplitMode;
  readonly totalCents: Cents;
  readonly paidCents: Cents;
  readonly shareCents: Cents;
  /** paid − share: positive means this expense made the family a creditor. */
  readonly netCents: Cents;
  readonly basis?: EqualBasis;
  /** Heads counted for a per-head equal split. */
  readonly weight?: number;
  readonly items?: readonly ItemLine[];
  readonly extras?: readonly ExtraLine[];
}

export interface PaymentExplanation {
  readonly paymentId: string;
  readonly counterpartId: ParticipantId;
  readonly amountCents: Cents;
}

export interface Explanation {
  readonly participantId: ParticipantId;
  readonly balanceCents: Cents;
  readonly expenses: readonly ExpenseExplanation[];
  readonly paymentsSent: readonly PaymentExplanation[];
  readonly paymentsReceived: readonly PaymentExplanation[];
}

function explainExpense(
  expense: Expense,
  participantId: ParticipantId,
  participants: readonly Participant[],
): ExpenseExplanation | undefined {
  const paidCents = expense.payers.find((p) => p.participantId === participantId)?.amountCents ?? 0;
  const base = {
    expenseId: expense.id,
    title: expense.title,
    splitMode: expense.splitMode,
    totalCents: expense.totalCents,
  };

  if (expense.splitMode === "itemized") {
    const breakdown = computeItemizedBreakdown(expense, participants);
    const shareCents = breakdown.shares.get(participantId) ?? 0;
    if (paidCents === 0 && !breakdown.shares.has(participantId)) return undefined;
    const lines = breakdown.lines.get(participantId);
    return {
      ...base,
      paidCents,
      shareCents,
      netCents: paidCents - shareCents,
      items: lines?.items ?? [],
      extras: lines?.extras ?? [],
    };
  }

  const shares = computeShares(expense, participants);
  if (paidCents === 0 && !shares.has(participantId)) return undefined;
  const shareCents = shares.get(participantId) ?? 0;
  const result = { ...base, paidCents, shareCents, netCents: paidCents - shareCents };
  if (expense.splitMode === "exact") return result;
  if (expense.basis === "per_family") return { ...result, basis: expense.basis };
  // The family is a payer or included, so it is a known participant.
  const weight = indexParticipants(participants).get(participantId)!.weight;
  return { ...result, basis: expense.basis, weight };
}

/** Everything a family needs to understand its balance: per expense, plus payments. */
export function explain(
  participantId: ParticipantId,
  expenses: readonly Expense[],
  payments: readonly Payment[],
  participants: readonly Participant[],
): Explanation {
  const activePayments = payments.filter(isActive);
  const toLine = (payment: Payment, counterpartId: ParticipantId): PaymentExplanation => ({
    paymentId: payment.id,
    counterpartId,
    amountCents: payment.amountCents,
  });
  return {
    participantId,
    balanceCents: computeBalances(expenses, payments, participants).get(participantId) ?? 0,
    expenses: expenses
      .filter(isActive)
      .map((expense) => explainExpense(expense, participantId, participants))
      .filter((line): line is ExpenseExplanation => line !== undefined),
    paymentsSent: activePayments
      .filter((p) => p.fromParticipantId === participantId)
      .map((p) => toLine(p, p.toParticipantId)),
    paymentsReceived: activePayments
      .filter((p) => p.toParticipantId === participantId)
      .map((p) => toLine(p, p.fromParticipantId)),
  };
}
