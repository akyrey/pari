import { assertCents, sumCents } from "./cents";
import { MoneyError } from "./errors";
import type { Balances, ParticipantId, Transfer } from "./types";

interface Position {
  readonly id: ParticipantId;
  readonly order: number;
  amount: number;
}

/** Largest amount first; ties keep the caller's (stable participant) order. */
function largest(positions: readonly Position[]): Position | undefined {
  let best: Position | undefined;
  for (const position of positions) {
    if (position.amount === 0) continue;
    if (!best || position.amount > best.amount) best = position;
  }
  return best;
}

/**
 * Greedy settlement plan: repeatedly the largest debtor pays the largest creditor
 * min(|debt|, credit). Each step zeroes at least one balance, so at most n − 1 transfers.
 * Iteration order of `balances` is the tie-break, so pass participants in stable order.
 */
export function settle(balances: Balances): Transfer[] {
  for (const amount of balances.values()) assertCents(amount, "balance");
  if (sumCents(balances.values()) !== 0) {
    throw new MoneyError("unbalanced", "balances must sum to zero");
  }

  const entries = [...balances.entries()];
  const creditors: Position[] = entries
    .filter(([, v]) => v > 0)
    .map(([id, v], order) => ({ id, order, amount: v }));
  const debtors: Position[] = entries
    .filter(([, v]) => v < 0)
    .map(([id, v], order) => ({ id, order, amount: -v }));

  const transfers: Transfer[] = [];
  for (;;) {
    const creditor = largest(creditors);
    const debtor = largest(debtors);
    if (!creditor || !debtor) break;
    const amountCents = Math.min(creditor.amount, debtor.amount);
    transfers.push({ fromParticipantId: debtor.id, toParticipantId: creditor.id, amountCents });
    creditor.amount -= amountCents;
    debtor.amount -= amountCents;
  }
  return transfers;
}
