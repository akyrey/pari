"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useEvent } from "@/components/event/event-context";
import { PaperclipIcon, PlusIcon } from "@/components/ui/icons";
import type { Locale } from "@/i18n/locale";
import { formatCents, formatShortDate } from "@/lib/format/money-format";
import type { SplitMode } from "@/lib/money/types";

export interface ExpenseSummary {
  readonly id: string;
  readonly title: string;
  readonly date: string;
  readonly totalCents: number;
  readonly splitMode: SplitMode;
  readonly payerIds: readonly string[];
  /** participantId → share; null if the stored expense could not be computed. */
  readonly shares: Readonly<Record<string, number>> | null;
  readonly attachmentCount: number;
}

export function ExpenseList({ expenses }: { readonly expenses: readonly ExpenseSummary[] }) {
  const t = useTranslations("expenses");
  const tAttachments = useTranslations("attachments");
  const locale = useLocale() as Locale;
  const { token, participants, me, readOnly } = useEvent();
  const names = new Map(participants.map((p) => [p.id, p.name]));
  const total = expenses.reduce((sum, e) => sum + e.totalCents, 0);
  const myTotal = me ? expenses.reduce((sum, e) => sum + (e.shares?.[me.id] ?? 0), 0) : null;

  return (
    <>
      <section className="grid grid-cols-2 gap-3" aria-label={t("totalSpent")}>
        <div className="rounded-[var(--radius-card)] bg-brand-600 p-4 text-on-brand shadow-sm">
          <p className="text-sm opacity-90">{t("totalSpent")}</p>
          <p className="text-2xl font-bold tabular-nums">{formatCents(total, locale)}</p>
        </div>
        <div className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
          <p className="text-sm text-ink-muted">{t("yourShare")}</p>
          <p className="text-2xl font-bold tabular-nums">
            {myTotal === null ? "—" : formatCents(myTotal, locale)}
          </p>
        </div>
      </section>

      {expenses.length === 0 ? (
        <p className="rounded-[var(--radius-card)] border border-dashed border-line p-6 text-center text-ink-muted">
          {t("empty")}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {expenses.toReversed().map((expense) => {
            const payers =
              expense.payerIds.length === 1
                ? (names.get(expense.payerIds[0]!) ?? "")
                : t("paidByMany", { count: expense.payerIds.length });
            const mine = me ? expense.shares?.[me.id] : undefined;
            return (
              <li key={expense.id}>
                <Link
                  href={`/e/${token}/expense/${expense.id}`}
                  className="flex items-center gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 transition-colors hover:border-brand-500"
                >
                  <div className="flex w-12 shrink-0 flex-col items-center rounded-xl bg-brand-50 py-1.5 text-brand-700">
                    <span className="text-xs font-semibold">
                      {formatShortDate(expense.date, locale)}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-semibold">{expense.title}</p>
                    <p className="flex items-center gap-1 truncate text-sm text-ink-muted">
                      <span className="truncate">
                        {t("paidBy")} {payers} · {t(`modes.${expense.splitMode}`)}
                      </span>
                      {expense.attachmentCount > 0 && (
                        <span className="flex shrink-0 items-center gap-0.5">
                          <PaperclipIcon size={16} />
                          <span aria-hidden="true">{expense.attachmentCount}</span>
                          <span className="sr-only">
                            {tAttachments("count", { count: expense.attachmentCount })}
                          </span>
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold tabular-nums">
                      {formatCents(expense.totalCents, locale)}
                    </p>
                    {mine !== undefined && (
                      <p className="text-xs tabular-nums text-ink-muted">
                        {t("you")}: {formatCents(mine, locale)}
                      </p>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {!readOnly && (
        <Link
          href={`/e/${token}/expense/new`}
          className="fixed bottom-24 right-4 z-10 flex min-h-14 items-center gap-2 rounded-full bg-brand-600 px-5 text-base font-bold text-on-brand shadow-xl transition-transform hover:bg-brand-700 active:scale-95 sm:right-[calc(50%-14rem)]"
        >
          <PlusIcon size={24} />
          {t("new")}
        </Link>
      )}
    </>
  );
}
