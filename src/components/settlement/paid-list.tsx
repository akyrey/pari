"use client";

import { useLocale, useTranslations } from "next-intl";
import type { EventParticipant } from "@/components/event/event-context";
import type { Locale } from "@/i18n/locale";
import { formatCents } from "@/lib/format/money-format";

export interface PaidPayment {
  readonly id: string;
  readonly fromParticipantId: string;
  readonly toParticipantId: string;
  readonly amountCents: number;
}

interface PaidListProps {
  readonly payments: readonly PaidPayment[];
  readonly participants: readonly EventParticipant[];
  readonly readOnly: boolean;
  readonly busy: boolean;
  readonly pendingId: string | null;
  readonly onUnmark: (id: string) => void;
}

export function PaidList({
  payments,
  participants,
  readOnly,
  busy,
  pendingId,
  onUnmark,
}: PaidListProps) {
  const t = useTranslations("settlement");
  const locale = useLocale() as Locale;
  const names = new Map(participants.map((p) => [p.id, p.name]));
  if (payments.length === 0) return null;

  return (
    <section className="flex flex-col gap-2" aria-labelledby="paid-heading">
      <h2 id="paid-heading" className="text-lg font-bold">
        {t("paidTitle")}
      </h2>
      <ul className="flex flex-col gap-2">
        {payments.map((payment) => {
          const from = names.get(payment.fromParticipantId) ?? "?";
          const to = names.get(payment.toParticipantId) ?? "?";
          return (
            <li key={payment.id}>
              <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[var(--radius-control)] border border-line bg-surface px-3 has-[:disabled]:cursor-not-allowed">
                <input
                  type="checkbox"
                  checked={pendingId !== payment.id}
                  disabled={readOnly}
                  aria-disabled={busy || undefined}
                  aria-label={t("unmarkPaid", { from, to })}
                  onChange={() => {
                    if (!busy) onUnmark(payment.id);
                  }}
                  className="size-6 accent-brand-600"
                />
                <span className="flex-1 text-ink-muted line-through decoration-ink-muted/50">
                  {t("paidLine", { from, to })}
                </span>
                <span className="font-semibold tabular-nums">
                  {formatCents(payment.amountCents, locale)}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
