import { MoneyError } from "./errors";
import type { Participant, ParticipantId } from "./types";

function compareIds(a: ParticipantId, b: ParticipantId): number {
  return Number(a > b) - Number(a < b);
}

/** Stable participant order used for every tie-break: sortOrder, then id. */
export function orderParticipants(participants: readonly Participant[]): Participant[] {
  return participants.toSorted((a, b) => a.sortOrder - b.sortOrder || compareIds(a.id, b.id));
}

export type ParticipantIndex = ReadonlyMap<ParticipantId, Participant>;

/** Map of participants in stable order (Map preserves insertion order). */
export function indexParticipants(participants: readonly Participant[]): ParticipantIndex {
  return new Map(orderParticipants(participants).map((p) => [p.id, p]));
}

/**
 * Validates a list of participant ids (non-empty unless allowed, unique, known) and returns
 * them in stable participant order.
 */
export function resolveParticipants(
  ids: readonly ParticipantId[],
  index: ParticipantIndex,
  { allowEmpty = false }: { allowEmpty?: boolean } = {},
): Participant[] {
  if (ids.length === 0 && !allowEmpty) {
    throw new MoneyError("no_participants", "at least one family is required");
  }
  const seen = new Set<ParticipantId>();
  for (const id of ids) {
    if (seen.has(id)) throw new MoneyError("duplicate_participant", "family listed twice", { id });
    if (!index.has(id)) throw new MoneyError("unknown_participant", "unknown family", { id });
    seen.add(id);
  }
  return [...index.values()].filter((p) => seen.has(p.id));
}
