import { allocate } from "./allocate";
import type { Cents } from "./cents";
import { indexParticipants, resolveParticipants } from "./participants";
import type { ExactShare, Participant, ParticipantId } from "./types";

export interface RatioEntry {
  readonly participantId: ParticipantId;
  /** Any non-negative proportion: a percentage (33.33) or a ratio part (2 of 2:1). */
  readonly ratio: number;
}

/** Turns percentages or ratios into exact amounts that sum to `totalCents`, in stable order. */
export function ratiosToAmounts(
  totalCents: Cents,
  entries: readonly RatioEntry[],
  participants: readonly Participant[],
): ExactShare[] {
  const ordered = resolveParticipants(
    entries.map((e) => e.participantId),
    indexParticipants(participants),
  );
  const ratioOf = new Map(entries.map((e) => [e.participantId, e.ratio]));
  const amounts = allocate(
    totalCents,
    ordered.map((p) => ratioOf.get(p.id)!),
  );
  return ordered.map((p, i) => ({ participantId: p.id, amountCents: amounts[i]! }));
}
