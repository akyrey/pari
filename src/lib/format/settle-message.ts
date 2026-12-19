import type { Locale } from "@/i18n/locale";
import type { Cents } from "@/lib/money/cents";
import { formatCents, formatShortDate } from "./money-format";

export interface SettleMessageInput {
  readonly locale: Locale;
  readonly eventName: string;
  readonly eventDate: string;
  readonly amountCents: Cents;
  /** From the point of view of the person copying the message. */
  readonly direction: "i_owe" | "you_owe";
  readonly link?: string;
}

/** Pre-written "Copia messaggio" text (SPEC §5.5). */
export function buildSettleMessage(input: SettleMessageInput): string {
  const amount = formatCents(input.amountCents, input.locale);
  const date = formatShortDate(input.eventDate, input.locale);
  const suffix = input.link ? ` → ${input.link}` : "";
  if (input.locale === "it") {
    const verb = input.direction === "i_owe" ? "ti devo" : "mi devi";
    return `Ciao! Per «${input.eventName}» (${date}) ${verb} ${amount}${suffix}`;
  }
  const verb = input.direction === "i_owe" ? "I owe you" : "you owe me";
  return `Hi! For “${input.eventName}” (${date}) ${verb} ${amount}${suffix}`;
}
