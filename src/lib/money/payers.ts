import { assertCents, sumCents, type Cents } from "./cents";
import { MoneyError } from "./errors";
import { indexParticipants, resolveParticipants } from "./participants";
import type { Participant, Payer } from "./types";

/** Payers must be ≥ 1 known, distinct families with positive amounts summing to the total. */
export function validatePayers(
  totalCents: Cents,
  payers: readonly Payer[],
  participants: readonly Participant[],
): void {
  resolveParticipants(
    payers.map((p) => p.participantId),
    indexParticipants(participants),
  );
  for (const payer of payers) {
    assertCents(payer.amountCents, "paid amount");
    if (payer.amountCents <= 0)
      throw new MoneyError("invalid_amount", "paid amounts must be positive");
  }
  const paid = sumCents(payers.map((p) => p.amountCents));
  if (paid !== totalCents) {
    throw new MoneyError("payers_mismatch", "paid amounts must add up to the total", {
      differenceCents: totalCents - paid,
    });
  }
}
