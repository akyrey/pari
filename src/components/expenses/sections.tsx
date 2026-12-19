"use client";

import { useLocale, useTranslations } from "next-intl";
import type { EventParticipant } from "@/components/event/event-context";
import { AmountInput } from "@/components/ui/amount-input";
import { Chips } from "@/components/ui/chips";
import { cx } from "@/components/ui/cx";
import { Segmented } from "@/components/ui/segmented";
import type { Locale } from "@/i18n/locale";
import { formatCents, parseEuroInput } from "@/lib/format/money-format";
import { sumCents } from "@/lib/money/cents";
import type { EqualBasis } from "@/lib/money/types";
import { draftTotalCents, type ExpenseDraft, type PayerDraft } from "./draft";

export interface SectionProps {
  readonly draft: ExpenseDraft;
  readonly update: (patch: Partial<ExpenseDraft>) => void;
  readonly participants: readonly EventParticipant[];
  readonly errorFor: (key: string) => string | undefined;
}

export const chipOptions = (participants: readonly EventParticipant[]) =>
  participants.map((p) => ({ id: p.id, label: p.name }));

export function EqualSection({ draft, update, participants }: SectionProps) {
  const t = useTranslations("expenses");
  return (
    <section className="flex flex-col gap-3" aria-label={t("modes.equal")}>
      <Segmented<EqualBasis>
        label={t("basisLabel")}
        value={draft.basis}
        options={[
          { value: "per_family", label: t("basis.per_family") },
          { value: "per_head", label: t("basis.per_head") },
        ]}
        onChange={(basis) => update({ basis })}
      />
      <h3 className="text-sm font-semibold text-ink-muted">{t("includedLabel")}</h3>
      <Chips
        label={t("includedLabel")}
        options={chipOptions(participants)}
        selected={draft.included}
        onChange={(included) => update({ included })}
      />
    </section>
  );
}

export function ExactSection({ draft, update, participants, errorFor }: SectionProps) {
  const t = useTranslations("expenses");
  const locale = useLocale() as Locale;
  const total = parseEuroInput(draft.total);
  const assigned = sumCents(Object.values(draft.exact).map((v) => parseEuroInput(v) ?? 0));
  const diff = total === null ? null : total - assigned;
  return (
    <section className="flex flex-col gap-3" aria-label={t("modes.exact")}>
      <h3 className="text-sm font-semibold text-ink-muted">{t("exactLabel")}</h3>
      {participants.map((p) => (
        <div key={p.id} className="grid grid-cols-[1fr_9rem] items-center gap-3">
          <span className="truncate font-medium">{p.name}</span>
          <AmountInput
            label={p.name}
            hideLabel
            value={draft.exact[p.id] ?? ""}
            error={errorFor(`exact.${p.id}`)}
            onChange={(value) => update({ exact: { ...draft.exact, [p.id]: value } })}
          />
        </div>
      ))}
      {/* Always mounted so screen readers announce changes to the remaining amount. */}
      <p
        aria-live="polite"
        className={cx("min-h-5 text-sm font-semibold", diff === 0 ? "text-owed" : "text-warn")}
      >
        {diff === null
          ? ""
          : diff === 0
            ? t("balanced")
            : diff > 0
              ? t("remaining", { amount: formatCents(diff, locale) })
              : t("over", { amount: formatCents(-diff, locale) })}
      </p>
    </section>
  );
}

interface PayersProps extends SectionProps {
  readonly meId: string | null;
}

export function PayersSection({ draft, update, participants, errorFor, meId }: PayersProps) {
  const t = useTranslations("expenses");
  const locale = useLocale() as Locale;
  const selected = draft.payers.map((p) => p.participantId);
  const amounts = new Map(draft.payers.map((p) => [p.participantId, p.amount]));
  const setPayers = (ids: string[]) =>
    update({
      payers: ids.map<PayerDraft>((id) => ({ participantId: id, amount: amounts.get(id) ?? "" })),
    });

  return (
    <section className="flex flex-col gap-3" aria-labelledby="payers-heading">
      <h3 id="payers-heading" className="text-sm font-semibold text-ink-muted">
        {t("payersLabel")}
      </h3>
      <Chips
        label={t("payersLabel")}
        options={participants.map((p) => ({
          id: p.id,
          label: p.id === meId ? `${p.name} (${t("you")})` : p.name,
        }))}
        selected={selected}
        onChange={setPayers}
      />
      {draft.payers.length > 1 &&
        draft.payers.map((payer) => {
          const name = participants.find((p) => p.id === payer.participantId)?.name ?? "";
          return (
            <div key={payer.participantId} className="grid grid-cols-[1fr_9rem] items-center gap-3">
              <span className="truncate font-medium">{name}</span>
              <AmountInput
                label={t("payerAmount", { name })}
                hideLabel
                value={payer.amount}
                error={errorFor(`payer.${payer.participantId}`)}
                onChange={(amount) =>
                  update({
                    payers: draft.payers.map((p) =>
                      p.participantId === payer.participantId ? { ...p, amount } : p,
                    ),
                  })
                }
              />
            </div>
          );
        })}
      {draft.payers.length > 1 && <PayersBalance draft={draft} locale={locale} />}
      {errorFor("payers") && (
        <p role="alert" className="text-xs font-medium text-owes">
          {errorFor("payers")}
        </p>
      )}
    </section>
  );
}

function PayersBalance({
  draft,
  locale,
}: {
  readonly draft: ExpenseDraft;
  readonly locale: Locale;
}) {
  const t = useTranslations("expenses");
  const total = draftTotalCents(draft);
  const paid = sumCents(draft.payers.map((p) => parseEuroInput(p.amount) ?? 0));
  const diff = total === null ? null : total - paid;
  const text =
    diff === null
      ? ""
      : diff === 0
        ? t("balanced")
        : diff > 0
          ? t("remaining", { amount: formatCents(diff, locale) })
          : t("over", { amount: formatCents(-diff, locale) });
  // Always mounted so screen readers announce changes.
  return (
    <p
      aria-live="polite"
      className={cx("min-h-5 text-sm font-semibold", diff === 0 ? "text-owed" : "text-warn")}
    >
      {text}
    </p>
  );
}
