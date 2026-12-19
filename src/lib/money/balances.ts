import { isActive } from "./active";
import { assertCents, type Cents } from "./cents";
import { MoneyError } from "./errors";
import { indexParticipants } from "./participants";
import { validatePayers } from "./payers";
import { computeShares } from "./shares";
import type { Balances, Expense, Participant, ParticipantId, Payment } from "./types";

/**
 * Balance(f) = Σ paid by f − Σ shares of f + Σ payments sent by f − Σ payments received by f.
 * Positive = is owed money. Soft-deleted expenses and payments are ignored.
 */
export function computeBalances(
  expenses: readonly Expense[],
  payments: readonly Payment[],
  participants: readonly Participant[],
): Balances {
  const index = indexParticipants(participants);
  const balances = new Map<ParticipantId, Cents>([...index.keys()].map((id) => [id, 0]));
  const add = (id: ParticipantId, delta: Cents) => {
    const current = balances.get(id);
    if (current === undefined)
      throw new MoneyError("unknown_participant", "unknown family", { id });
    balances.set(id, current + delta);
  };

  for (const expense of expenses.filter(isActive)) {
    validatePayers(expense.totalCents, expense.payers, participants);
    for (const payer of expense.payers) add(payer.participantId, payer.amountCents);
    for (const [id, share] of computeShares(expense, participants)) add(id, -share);
  }
  for (const payment of payments.filter(isActive)) {
    assertCents(payment.amountCents, "payment");
    if (payment.amountCents <= 0)
      throw new MoneyError("invalid_amount", "payments must be positive");
    add(payment.fromParticipantId, payment.amountCents);
    add(payment.toParticipantId, -payment.amountCents);
  }
  return balances;
}
