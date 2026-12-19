"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
    <Card className={highlight ? "flex flex-col gap-3 border-brand-500" : "flex flex-col gap-3"}>
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-base">
          <span className="font-semibold">{transfer.from.name}</span>
          <span aria-hidden="true" className="px-1 text-ink-muted">
            →
          </span>
          <span className="font-semibold">{transfer.to.name}</span>
        </p>
        <p className="shrink-0 text-xl font-bold tabular-nums">{amount}</p>
      </div>

      {transfer.payLink && transfer.role !== "payee" && (
        <SatispayPay link={transfer.payLink} amount={amount} recipient={transfer.to.name} />
      )}
      {!transfer.payLink && (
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

      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          className="min-h-11 text-sm"
          onClick={() => onCopy(`${transfer.key}:message`, transfer.message)}
        >
          {copyLabel(`${transfer.key}:message`, t("copyMessage"))}
        </Button>
        <Button
          variant="secondary"
          className="min-h-11 text-sm"
          onClick={() =>
            onCopy(`${transfer.key}:amount`, formatPlainAmount(transfer.amountCents, locale))
          }
        >
          {copyLabel(`${transfer.key}:amount`, t("copyAmount"))}
        </Button>
      </div>

      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[var(--radius-control)] border border-line px-3 has-[:checked]:bg-brand-50 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
        <input
          type="checkbox"
          checked={pending}
          disabled={readOnly}
          aria-disabled={busy || undefined}
          aria-busy={pending || undefined}
          aria-label={t("markPaid", { from: transfer.from.name, to: transfer.to.name, amount })}
          aria-describedby={`${transfer.key}-paid-help`}
          onChange={() => {
            if (!busy) onPaid(transfer);
          }}
          className="size-6 accent-brand-600"
        />
        <span aria-hidden="true" className="font-semibold">
          {t("paid")}
        </span>
        <span id={`${transfer.key}-paid-help`} className="text-xs text-ink-muted">
          {t("paidHelp")}
        </span>
      </label>
    </Card>
  );
}
