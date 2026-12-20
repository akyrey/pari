"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { recordManualPaymentAction } from "@/app/actions/settlement";
import type { EventParticipant } from "@/components/event/event-context";
import { AmountInput } from "@/components/ui/amount-input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useErrorMessage } from "@/components/ui/use-error-message";
import type { Locale } from "@/i18n/locale";
import { formatCents } from "@/lib/format/money-format";
import { defaultParties, keepLiveParties, readManualPayment, type Parties } from "./manual-payment";

interface ManualPaymentFormProps {
  readonly token: string;
  readonly participants: readonly EventParticipant[];
  readonly meId: string | null;
  /** Screen-reader confirmation, announced by the settlement view. */
  readonly onRecorded: (announcement: string) => void;
}

const SELECT_CLASSES =
  "min-h-12 w-full rounded-[var(--radius-control)] border border-line bg-surface px-3 text-base";

/** "Registra un pagamento": money that changed hands outside the suggested plan. */
export function ManualPaymentForm({
  token,
  participants,
  meId,
  onRecorded,
}: ManualPaymentFormProps) {
  const t = useTranslations("settlement");
  const locale = useLocale() as Locale;
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [chosen, setParties] = useState<Parties>(() => defaultParties(participants, meId));
  // Polling may remove a family while the form is open: never submit a stale id.
  const parties = keepLiveParties(chosen, participants, meId);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstFieldRef = useRef<HTMLSelectElement>(null);
  const partiesErrorId = `${id}-parties-error`;
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<{ field: "parties" | "amount" | "form"; text: string }>();
  const [pending, startTransition] = useTransition();
  const names = new Map(participants.map((p) => [p.id, p.name]));

  // Opening moves focus into the form; closing returns it to the section heading.
  useEffect(() => {
    if (open) firstFieldRef.current?.focus();
  }, [open]);

  const reset = () => {
    setOpen(false);
    setAmount("");
    setError(undefined);
    setParties(defaultParties(participants, meId));
    headingRef.current?.focus();
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const read = readManualPayment({ ...parties, amount });
    if (!read.ok) {
      setError(
        read.error === "same_family"
          ? { field: "parties", text: t("manualSameFamily") }
          : { field: "amount", text: t("manualAmountInvalid") },
      );
      return;
    }
    setError(undefined);
    startTransition(async () => {
      const result = await recordManualPaymentAction(token, meId, read.input).catch(() => null);
      if (!result?.ok) {
        setError({ field: "form", text: errorMessage(result?.error ?? "network") ?? "" });
        return;
      }
      onRecorded(
        t("manualAnnounce", {
          amount: formatCents(read.input.amountCents, locale),
          from: names.get(read.input.fromParticipantId) ?? "",
          to: names.get(read.input.toParticipantId) ?? "",
        }),
      );
      reset();
      router.refresh();
    });
  };

  if (participants.length < 2) return null;

  return (
    <section className="flex flex-col gap-3" aria-labelledby={`${id}-title`}>
      <div>
        <h2
          id={`${id}-title`}
          ref={headingRef}
          tabIndex={-1}
          className="text-lg font-bold outline-none"
        >
          {t("manualTitle")}
        </h2>
        <p className="text-sm text-ink-muted">{t("manualHint")}</p>
      </div>
      {!open ? (
        <Button
          variant="secondary"
          onClick={() => {
            // The visitor's family may load after mount: pick defaults when opening.
            setParties(defaultParties(participants, meId));
            setOpen(true);
          }}
        >
          {t("manualOpen")}
        </Button>
      ) : (
        <Card>
          <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
            <div className="grid grid-cols-2 gap-3">
              <PartySelect
                ref={firstFieldRef}
                errorId={error?.field === "parties" ? partiesErrorId : undefined}
                label={t("manualFrom")}
                value={parties.fromId}
                participants={participants}
                onChange={(fromId) => setParties({ ...parties, fromId })}
              />
              <PartySelect
                errorId={error?.field === "parties" ? partiesErrorId : undefined}
                label={t("manualTo")}
                value={parties.toId}
                participants={participants}
                onChange={(toId) => setParties({ ...parties, toId })}
              />
            </div>
            {error?.field === "parties" && (
              <p id={partiesErrorId} role="alert" className="text-xs font-medium text-owes">
                {error.text}
              </p>
            )}
            <AmountInput
              label={t("manualAmount")}
              value={amount}
              onChange={setAmount}
              error={error?.field === "amount" ? error.text : undefined}
            />
            {error?.field === "form" && (
              <p role="alert" className="text-sm font-medium text-owes">
                {error.text}
              </p>
            )}
            <div className="flex gap-3">
              <Button type="submit" className="flex-1" aria-busy={pending} disabled={pending}>
                {t("manualSubmit")}
              </Button>
              <Button variant="ghost" onClick={reset} disabled={pending}>
                {t("manualCancel")}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </section>
  );
}

function PartySelect({
  ref,
  errorId,
  label,
  value,
  participants,
  onChange,
}: {
  readonly ref?: React.Ref<HTMLSelectElement>;
  /** Set while the pair is invalid; describes the field and marks it invalid. */
  readonly errorId?: string;
  readonly label: string;
  readonly value: string;
  readonly participants: readonly EventParticipant[];
  readonly onChange: (id: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <select
        ref={ref}
        id={id}
        aria-invalid={errorId ? true : undefined}
        aria-describedby={errorId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={SELECT_CLASSES}
      >
        {participants.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    </div>
  );
}
