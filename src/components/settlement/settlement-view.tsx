"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  recordPaymentAction,
  removePaymentAction,
  reopenEventAction,
} from "@/app/actions/settlement";
import { useEvent } from "@/components/event/event-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useCopy } from "@/components/ui/use-copy";
import { useErrorMessage } from "@/components/ui/use-error-message";
import type { Locale } from "@/i18n/locale";
import type { Explanation } from "@/lib/money/explain";
import type { Transfer } from "@/lib/money/types";
import { BalancesList } from "./balances-list";
import { Breakdown } from "./breakdown";
import { PaidList, type PaidPayment } from "./paid-list";
import { TransferCard } from "./transfer-card";
import { toTransferViews, type TransferView } from "./transfer-view";

export interface SettlementData {
  readonly balances: Readonly<Record<string, number>>;
  readonly plan: readonly Transfer[];
  readonly payments: readonly PaidPayment[];
  readonly explanations: readonly Explanation[];
  readonly hasExpenses: boolean;
}

type Pending =
  { readonly kind: "pay"; readonly key: string } | { readonly kind: "unmark"; readonly id: string };

export function SettlementView({ data }: { readonly data: SettlementData }) {
  const t = useTranslations("settlement");
  const locale = useLocale() as Locale;
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const { token, event, participants, me, readOnly } = useEvent();
  const { state: copyState, copy } = useCopy();
  const [pending, setPending] = useState<Pending | null>(null);
  const [notice, setNotice] = useState<{ text: string; alert: boolean } | null>(null);
  const [, startTransition] = useTransition();
  const meId = me?.id ?? null;
  const transfers = toTransferViews(data.plan, participants, meId, event, locale);

  const run = (next: Pending, action: () => Promise<{ ok: boolean; error?: string } | null>) => {
    setPending(next);
    setNotice(null);
    startTransition(async () => {
      const result = await action().catch(() => null);
      setPending(null);
      if (!result) {
        setNotice({ text: errorMessage("network") ?? "", alert: true });
        return;
      }
      if (!result.ok) {
        const text = result.error === "conflict" ? t("planChanged") : errorMessage(result.error);
        setNotice({ text: text ?? "", alert: result.error !== "conflict" });
      }
      router.refresh();
    });
  };

  const markPaid = (transfer: TransferView) =>
    run({ kind: "pay", key: transfer.key }, () =>
      recordPaymentAction(token, meId, {
        fromParticipantId: transfer.from.id,
        toParticipantId: transfer.to.id,
        amountCents: transfer.amountCents,
      }),
    );
  const unmark = (id: string) =>
    run({ kind: "unmark", id }, () => removePaymentAction(token, meId, id));
  const reopen = () => run({ kind: "unmark", id: "reopen" }, () => reopenEventAction(token, meId));

  if (!data.hasExpenses) {
    return (
      <p className="rounded-[var(--radius-card)] border border-dashed border-line p-6 text-center text-ink-muted">
        {t("noExpenses")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {event.status === "settled" && (
        <Card className="flex items-center gap-3 border-brand-500 bg-brand-50">
          <div className="flex-1">
            <p className="font-bold">{t("settledTitle")}</p>
            <p className="text-sm text-ink-muted">{t("settledBody")}</p>
          </div>
          <Button variant="secondary" onClick={reopen} disabled={pending !== null}>
            {t("reopen")}
          </Button>
        </Card>
      )}

      <section className="flex flex-col gap-2" aria-labelledby="balances-heading">
        <h2 id="balances-heading" className="text-lg font-bold">
          {t("balancesTitle")}
        </h2>
        <BalancesList participants={participants} balances={data.balances} meId={meId} />
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="plan-heading">
        <div>
          <h2 id="plan-heading" className="text-lg font-bold">
            {t("planTitle")}
          </h2>
          <p className="text-sm text-ink-muted">{t("planHint")}</p>
        </div>
        {notice && (
          <p
            role={notice.alert ? "alert" : "status"}
            className={
              notice.alert ? "text-sm font-medium text-owes" : "text-sm font-medium text-warn"
            }
          >
            {notice.text}
          </p>
        )}
        {transfers.length === 0 ? (
          <p className="rounded-[var(--radius-card)] border border-dashed border-line p-4 text-center text-ink-muted">
            {t("planEmpty")}
          </p>
        ) : (
          transfers.map((transfer) => (
            <TransferCard
              key={transfer.key}
              transfer={transfer}
              token={token}
              readOnly={readOnly || pending !== null}
              pending={pending?.kind === "pay" && pending.key === transfer.key}
              copyState={copyState}
              onCopy={(key, text) => void copy(key, text)}
              onPaid={markPaid}
            />
          ))
        )}
      </section>

      <PaidList
        payments={data.payments}
        participants={participants}
        readOnly={readOnly}
        pendingId={pending?.kind === "unmark" ? pending.id : pending ? "busy" : null}
        onUnmark={unmark}
      />

      <Breakdown explanations={data.explanations} participants={participants} meId={meId} />
    </div>
  );
}
