import { parseEuroInput } from "@/lib/format/money-format";

export interface Parties {
  readonly fromId: string;
  readonly toId: string;
}

export interface ManualPaymentDraft extends Parties {
  readonly amount: string;
}

export interface ManualPaymentInput {
  readonly fromParticipantId: string;
  readonly toParticipantId: string;
  readonly amountCents: number;
}

export type ManualPaymentRead =
  | { readonly ok: true; readonly input: ManualPaymentInput }
  | { readonly ok: false; readonly error: "same_family" | "amount" };

/** The common case is "someone paid me": another family pays the current one. */
export function defaultParties(
  participants: readonly { readonly id: string }[],
  meId: string | null,
): Parties {
  const toId = meId && participants.some((p) => p.id === meId) ? meId : (participants[0]?.id ?? "");
  const fromId = participants.find((p) => p.id !== toId)?.id ?? "";
  return { fromId, toId };
}

/** A family removed while the form is open falls back to the default for that side. */
export function keepLiveParties(
  parties: Parties,
  participants: readonly { readonly id: string }[],
  meId: string | null,
): Parties {
  const live = (id: string) => participants.some((p) => p.id === id);
  if (live(parties.fromId) && live(parties.toId)) return parties;
  const fallback = defaultParties(participants, meId);
  return {
    fromId: live(parties.fromId) ? parties.fromId : fallback.fromId,
    toId: live(parties.toId) ? parties.toId : fallback.toId,
  };
}

/** Validates the form before it reaches the server (which validates again). */
export function readManualPayment(draft: ManualPaymentDraft): ManualPaymentRead {
  if (draft.fromId === draft.toId) return { ok: false, error: "same_family" };
  const cents = parseEuroInput(draft.amount);
  if (cents === null || cents <= 0) return { ok: false, error: "amount" };
  return {
    ok: true,
    input: { fromParticipantId: draft.fromId, toParticipantId: draft.toId, amountCents: cents },
  };
}
