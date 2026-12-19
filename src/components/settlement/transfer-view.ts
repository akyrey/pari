import type { EventParticipant } from "@/components/event/event-context";
import type { Locale } from "@/i18n/locale";
import { buildSettleMessage } from "@/lib/format/settle-message";
import type { Cents } from "@/lib/money/cents";
import type { Transfer } from "@/lib/money/types";
import { buildSatispayLink, isSatispayId } from "@/lib/payments/satispay";

/** A malformed stored ID is treated as missing so one bad row cannot break the page. */
function safePayLink(satispayId: string | null, amountCents: Cents): string | null {
  if (!satispayId || !isSatispayId(satispayId)) return null;
  return buildSatispayLink(satispayId, amountCents);
}

export interface TransferView {
  readonly key: string;
  readonly from: EventParticipant;
  readonly to: EventParticipant;
  readonly amountCents: Cents;
  /** The visitor's relation to this transfer. */
  readonly role: "payer" | "payee" | "other";
  readonly payLink: string | null;
  /** "Copia messaggio" text: a reminder when the visitor is owed, otherwise from the debtor. */
  readonly message: string;
}

export function toTransferViews(
  plan: readonly Transfer[],
  participants: readonly EventParticipant[],
  meId: string | null,
  event: { readonly name: string; readonly date: string },
  locale: Locale,
): TransferView[] {
  const byId = new Map(participants.map((p) => [p.id, p]));
  return plan.flatMap((transfer) => {
    const from = byId.get(transfer.fromParticipantId);
    const to = byId.get(transfer.toParticipantId);
    if (!from || !to) return [];
    const role = meId === from.id ? "payer" : meId === to.id ? "payee" : "other";
    const payLink = safePayLink(to.satispayId, transfer.amountCents);
    const message = buildSettleMessage({
      locale,
      eventName: event.name,
      eventDate: event.date,
      amountCents: transfer.amountCents,
      direction: role === "payee" ? "you_owe" : "i_owe",
      ...(payLink ? { link: payLink } : {}),
    });
    return [
      {
        key: `${from.id}->${to.id}`,
        from,
        to,
        amountCents: transfer.amountCents,
        role,
        payLink,
        message,
      },
    ];
  });
}
