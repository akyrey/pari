"use client";

import { useLocale, useTranslations } from "next-intl";
import type { EventParticipant } from "@/components/event/event-context";
import { cx } from "@/components/ui/cx";
import type { Locale } from "@/i18n/locale";
import { formatCents } from "@/lib/format/money-format";

interface BalancesListProps {
  readonly participants: readonly EventParticipant[];
  readonly balances: Readonly<Record<string, number>>;
  readonly meId: string | null;
}

export function BalancesList({ participants, balances, meId }: BalancesListProps) {
  const t = useTranslations("settlement");
  const locale = useLocale() as Locale;
  const largest = Math.max(1, ...Object.values(balances).map(Math.abs));

  return (
    <ul className="flex flex-col gap-2" aria-label={t("balancesTitle")}>
      {participants.map((participant) => {
        const balance = balances[participant.id] ?? 0;
        const amount = formatCents(Math.abs(balance), locale);
        const label =
          balance > 0
            ? t("balanceOwed", { amount })
            : balance < 0
              ? t("balanceOwes", { amount })
              : t("balanceEven");
        const width = `${Math.round((Math.abs(balance) / largest) * 100)}%`;
        return (
          <li
            key={participant.id}
            className={cx(
              "relative overflow-hidden rounded-[var(--radius-control)] border border-line bg-surface px-4 py-3",
              participant.id === meId && "border-brand-500",
            )}
          >
            <div
              aria-hidden="true"
              style={{ width }}
              className={cx(
                "absolute inset-y-0 left-0 opacity-15",
                balance > 0 ? "bg-owed" : balance < 0 ? "bg-owes" : "",
              )}
            />
            <div className="relative flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate font-semibold">
                {participant.name}
                {participant.id === meId && (
                  <span className="ml-2 rounded-full bg-brand-100 px-2 py-0.5 text-xs text-brand-700">
                    {t("you")}
                  </span>
                )}
              </span>
              <span
                className={cx(
                  "shrink-0 font-bold tabular-nums",
                  balance > 0 ? "text-owed" : balance < 0 ? "text-owes" : "text-ink-muted",
                )}
              >
                {label}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
