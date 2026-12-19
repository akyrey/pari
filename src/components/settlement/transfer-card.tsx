"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cx } from "@/components/ui/cx";
import type { CopyState } from "@/components/ui/use-copy";
import type { Locale } from "@/i18n/locale";
import { formatCents, formatPlainAmount } from "@/lib/format/money-format";
import { SatispayPay } from "./satispay-pay";
import type { TransferView } from "./transfer-view";

interface TransferCardProps {
  readonly transfer: TransferView;
  readonly token: string;
  readonly readOnly: boolean;
  /** Another settlement action is running: stay focusable but ignore input. */
  readonly busy: boolean;
  readonly pending: boolean;
  readonly copyState: CopyState;
  readonly onCopy: (key: string, text: string) => void;
  readonly onPaid: (transfer: TransferView) => void;
}

export function TransferCard({
  transfer,
  token,
  readOnly,
  busy,
  pending,
  copyState,
  onCopy,
  onPaid,
}: TransferCardProps) {
  const t = useTranslations("settlement");
  const locale = useLocale() as Locale;
  const amount = formatCents(transfer.amountCents, locale);
  const copyLabel = (key: string, label: string) =>
    copyState?.key === key ? (copyState.ok ? t("copied") : t("copyFailed")) : label;
  const highlight = transfer.role !== "other";

  return (
    <Card
      className={cx(
        "flex flex-col gap-3",
        highlight ? "border-2 border-brand-500 shadow-sm" : "bg-canvas",
      )}
    >
      {highlight && (
        <p className="-mb-1 text-xs font-bold uppercase tracking-wide text-brand-700">
          {transfer.role === "payer" ? t("yourTurnToPay") : t("youReceive")}
        </p>
      )}
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-base">
          <span className="font-semibold">{transfer.from.name}</span>
          <span aria-hidden="true" className="px-1 text-ink-muted">
            →
          </span>
          <span className="font-semibold">{transfer.to.name}</span>
        </p>
        <p className={cx("shrink-0 font-bold tabular-nums", highlight ? "text-2xl" : "text-lg")}>
          {amount}
        </p>
      </div>

      {transfer.payLink && transfer.role === "payer" && (
        <SatispayPay link={transfer.payLink} amount={amount} recipient={transfer.to.name} />
      )}
      {!transfer.payLink && transfer.role !== "other" && (
        <p className="rounded-[var(--radius-control)] bg-canvas p-3 text-sm text-ink-muted">
          {transfer.role === "payee" ? (
            <>
              {t("missingSatispaySelf")}{" "}
              <Link
                href={`/e/${token}/families`}
                className="font-semibold text-brand-700 underline"
              >
                {t("addSatispay")}
              </Link>
            </>
          ) : (
            t("missingSatispayOther", { name: transfer.to.name })
          )}
        </p>
      )}

      <div className={cx("grid gap-2", highlight ? "grid-cols-2" : "grid-cols-1")}>
        <Button
          variant="secondary"
          className="min-h-11 text-sm"
          onClick={() => onCopy(`${transfer.key}:message`, transfer.message)}
        >
          {copyLabel(`${transfer.key}:message`, t("copyMessage"))}
        </Button>
        {highlight && (
          <Button
            variant="secondary"
            className="min-h-11 text-sm"
            onClick={() =>
              onCopy(`${transfer.key}:amount`, formatPlainAmount(transfer.amountCents, locale))
            }
          >
            {copyLabel(`${transfer.key}:amount`, t("copyAmount"))}
          </Button>
        )}
      </div>

      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[var(--radius-control)] border border-line px-3 has-[:checked]:bg-brand-50 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
        <input
          type="checkbox"
          checked={pending}
          disabled={readOnly}
          aria-disabled={busy || undefined}
          aria-busy={pending || undefined}
          aria-label={t("markPaid", { from: transfer.from.name, to: transfer.to.name, amount })}
          onChange={() => {
            if (!busy) onPaid(transfer);
          }}
          className="size-6 accent-brand-600"
        />
        <span aria-hidden="true" className="font-semibold">
          {t("paid")}
        </span>
      </label>
    </Card>
  );
}
