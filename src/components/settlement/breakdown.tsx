"use client";

import { useLocale, useTranslations } from "next-intl";
import type { EventParticipant } from "@/components/event/event-context";
import type { Locale } from "@/i18n/locale";
import { ChevronRightIcon } from "@/components/ui/icons";
import { formatCents } from "@/lib/format/money-format";
import type { ExpenseExplanation, Explanation } from "@/lib/money/explain";

interface BreakdownProps {
  readonly explanations: readonly Explanation[];
  readonly participants: readonly EventParticipant[];
  readonly meId: string | null;
}

/** Per-family "why": every expense with what they paid and owe, plus payments (SPEC §5.4). */
export function Breakdown({ explanations, participants, meId }: BreakdownProps) {
  const t = useTranslations("settlement");
  const locale = useLocale() as Locale;
  const names = new Map(participants.map((p) => [p.id, p.name]));
  const balanceText = (cents: number) => {
    const amount = formatCents(Math.abs(cents), locale);
    if (cents > 0) return t("balanceOwed", { amount });
    if (cents < 0) return t("balanceOwes", { amount });
    return t("balanceEven");
  };

  return (
    <section className="flex flex-col gap-2" aria-labelledby="breakdown-heading">
      <h2 id="breakdown-heading" className="text-lg font-bold">
        {t("breakdownTitle")}
      </h2>
      {explanations.map((explanation) => (
        <details
          key={explanation.participantId}
          open={explanation.participantId === meId}
          className="group rounded-[var(--radius-control)] border border-line bg-surface"
        >
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-2 font-semibold [&::-webkit-details-marker]:hidden">
            <ChevronRightIcon
              size={20}
              className="shrink-0 transition-transform group-open:rotate-90"
            />
            <span className="flex-1">{names.get(explanation.participantId)}</span>
            <span className="text-sm font-medium tabular-nums text-ink-muted">
              {balanceText(explanation.balanceCents)}
            </span>
          </summary>
          <div className="flex flex-col gap-3 border-t border-line px-4 py-3 text-sm">
            {explanation.expenses.length === 0 && (
              <p className="text-ink-muted">{t("breakdownEmpty")}</p>
            )}
            {explanation.expenses.map((line) => (
              <ExpenseLine key={line.expenseId} line={line} locale={locale} />
            ))}
            {explanation.paymentsSent.map((p) => (
              <p key={p.paymentId} className="flex justify-between">
                <span>{t("breakdownSent", { name: names.get(p.counterpartId) ?? "?" })}</span>
                <span className="tabular-nums">{formatCents(p.amountCents, locale)}</span>
              </p>
            ))}
            {explanation.paymentsReceived.map((p) => (
              <p key={p.paymentId} className="flex justify-between">
                <span>{t("breakdownReceived", { name: names.get(p.counterpartId) ?? "?" })}</span>
                <span className="tabular-nums">{formatCents(p.amountCents, locale)}</span>
              </p>
            ))}
          </div>
        </details>
      ))}
    </section>
  );
}

function ExpenseLine({
  line,
  locale,
}: {
  readonly line: ExpenseExplanation;
  readonly locale: Locale;
}) {
  const t = useTranslations("settlement");
  const te = useTranslations("expenses");
  const basis =
    line.basis === "per_head"
      ? t("perHead", { weight: line.weight ?? 1 })
      : line.basis === "per_family"
        ? t("perFamily")
        : null;
  const parts = [
    ...(line.items ?? []).map((item) => ({
      key: item.itemId,
      label: item.label,
      cents: item.shareCents,
    })),
    ...(line.extras ?? []).map((extra) => ({
      key: extra.extraId,
      label: extra.label,
      cents: extra.shareCents,
    })),
  ];
  return (
    <div className="flex flex-col gap-1">
      <p className="flex justify-between gap-2">
        <span className="font-semibold">{line.title}</span>
        <span className="tabular-nums font-semibold">{formatCents(line.netCents, locale)}</span>
      </p>
      <p className="text-ink-muted">
        {te(`modes.${line.splitMode}`)}
        {basis && ` · ${basis}`} ·{" "}
        {t("breakdownPaid", { amount: formatCents(line.paidCents, locale) })} ·{" "}
        {t("breakdownShare", { amount: formatCents(line.shareCents, locale) })}
      </p>
      {parts.length > 0 && (
        <ul className="pl-3 text-ink-muted">
          {parts.map((part) => (
            <li key={part.key} className="flex justify-between">
              <span>{part.label}</span>
              <span className="tabular-nums">{formatCents(part.cents, locale)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
