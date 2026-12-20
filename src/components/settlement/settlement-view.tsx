"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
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
import type { ActionResult } from "@/server/action-result";
import type { Explanation } from "@/lib/money/explain";
import type { Transfer } from "@/lib/money/types";
import { BalancesList } from "./balances-list";
import { Breakdown } from "./breakdown";
import { ManualPaymentForm } from "./manual-payment-form";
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

type Target =
  | { readonly kind: "pay"; readonly key: string }
  | { readonly kind: "unmark"; readonly id: string }
  | { readonly kind: "reopen" };

/** A pending action stays pending until fresh server data replaces the data it started from. */
interface Pending {
  readonly target: Target;
  readonly data: SettlementData;
}

export function SettlementView({ data }: { readonly data: SettlementData }) {
  const t = useTranslations("settlement");
  const locale = useLocale() as Locale;
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const { token, event, participants, me, readOnly } = useEvent();
  const { state: copyState, copy } = useCopy();
  const [pendingState, setPending] = useState<Pending | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const planHeading = useRef<HTMLHeadingElement>(null);
  const pending = pendingState?.data === data ? pendingState.target : null;
  const meId = me?.id ?? null;
  // The visitor's own transfers first, then everyone else's (stable within each group).
  const transfers = toTransferViews(data.plan, participants, meId, event, locale).toSorted(
    (a, b) => Number(a.role === "other") - Number(b.role === "other"),
  );

  const run = <T,>(
    target: Target,
    action: () => Promise<ActionResult<T>>,
    onSuccess: (value: T) => string,
  ) => {
    if (pending) return;
    setPending({ target, data });
    setError(null);
    startTransition(async () => {
      const result = await action().catch(() => null);
      if (!result || !result.ok) {
        setPending(null);
        const code = result?.error ?? "network";
        setError(code === "conflict" ? t("planChanged") : (errorMessage(code) ?? null));
        if (code === "conflict") router.refresh();
        return;
      }
      setAnnouncement(onSuccess(result.data));
      planHeading.current?.focus();
      router.refresh();
    });
  };

  const markPaid = (transfer: TransferView) =>
    run(
      { kind: "pay", key: transfer.key },
      () =>
        recordPaymentAction(token, meId, {
          fromParticipantId: transfer.from.id,
          toParticipantId: transfer.to.id,
          amountCents: transfer.amountCents,
        }),
      ({ settled }) =>
        settled
          ? t("announceSettled")
          : t("announcePaid", { from: transfer.from.name, to: transfer.to.name }),
    );
  const unmark = (id: string) =>
    run(
      { kind: "unmark", id },
      () => removePaymentAction(token, meId, id),
      () => t("announceUnpaid"),
    );
  const reopen = () =>
    run(
      { kind: "reopen" },
      () => reopenEventAction(token, meId),
      () => t("announceReopened"),
    );

  if (!data.hasExpenses) {
    return (
      <p className="rounded-[var(--radius-card)] border border-dashed border-line p-6 text-center text-ink-muted">
        {t("noExpenses")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      {error && (
        <p role="alert" className="text-sm font-medium text-owes">
          {error}
        </p>
      )}

      {event.status === "settled" && (
        <Card className="flex flex-col gap-3 border-brand-500 bg-brand-50">
          <div>
            <p className="font-bold">{t("settledTitle")}</p>
            <p className="text-sm text-ink-muted">{t("settledBody")}</p>
          </div>
          <Button
            variant="secondary"
            onClick={reopen}
            aria-disabled={pending !== null}
            aria-busy={pending?.kind === "reopen"}
          >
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
          <h2
            id="plan-heading"
            ref={planHeading}
            tabIndex={-1}
            className="text-lg font-bold outline-none"
          >
            {t("planTitle")}
          </h2>
          <p className="text-sm text-ink-muted">{t("planHint")}</p>
          {transfers.length > 0 && !readOnly && (
            <p className="text-sm text-ink-muted">{t("paidHelp")}</p>
          )}
        </div>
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
              readOnly={readOnly}
              busy={pending !== null}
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
        busy={pending !== null}
        pendingId={pending?.kind === "unmark" ? pending.id : null}
        onUnmark={unmark}
      />

      {!readOnly && (
        <ManualPaymentForm
          token={token}
          participants={participants}
          meId={meId}
          onRecorded={setAnnouncement}
        />
      )}

      <Breakdown explanations={data.explanations} participants={participants} meId={meId} />
    </div>
  );
}
