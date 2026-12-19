"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { AmountInput } from "@/components/ui/amount-input";
import { Chips } from "@/components/ui/chips";
import { CloseIcon, PlusIcon } from "@/components/ui/icons";
import { Segmented } from "@/components/ui/segmented";
import type { Locale } from "@/i18n/locale";
import { formatCents, parseEuroInput } from "@/lib/format/money-format";
import type { ExtraDistribution } from "@/lib/money/types";
import { draftTotalCents, newExtra, newItem, type ExtraDraft, type ItemDraft } from "./draft";
import { chipOptions, type SectionProps } from "./sections";

const PRESETS = [
  { key: "coperto", distribution: "proportional" },
  { key: "service", distribution: "proportional" },
  { key: "tip", distribution: "proportional" },
  { key: "discount", distribution: "proportional" },
] as const;

export function ItemizedSection({
  draft,
  update,
  participants,
  errorFor,
  meId,
}: SectionProps & { readonly meId: string | null }) {
  const t = useTranslations("expenses");
  const locale = useLocale() as Locale;
  const total = draftTotalCents(draft);

  const setItem = (key: string, patch: Partial<ItemDraft>) =>
    update({ items: draft.items.map((item) => (item.key === key ? { ...item, ...patch } : item)) });
  const setExtra = (key: string, patch: Partial<ExtraDraft>) =>
    update({
      extras: draft.extras.map((extra) => (extra.key === key ? { ...extra, ...patch } : extra)),
    });

  const errorId = (rowKey: string, field: string, errorKey: string) =>
    errorFor(errorKey) ? `${rowKey}-${field}-error` : undefined;

  // Newly added rows take focus once they mount; removing a row returns focus to "Add item".
  const focusKey = useRef<string | null>(null);
  const addItemButton = useRef<HTMLButtonElement>(null);
  const presetsGroup = useRef<HTMLDivElement>(null);
  const focusWhenNew = (key: string) => (element: HTMLInputElement | null) => {
    if (element && focusKey.current === key) {
      focusKey.current = null;
      element.focus();
    }
  };

  const addItem = () => {
    const last = draft.items.at(-1);
    const item = newItem(last?.assignees ?? (meId ? [meId] : []));
    focusKey.current = item.key;
    update({ items: [...draft.items, item] });
  };

  return (
    <section className="flex flex-col gap-4" aria-label={t("modes.itemized")}>
      <h3 className="text-sm font-semibold text-ink-muted">{t("items")}</h3>
      <ol className="flex flex-col gap-3">
        {draft.items.map((item, index) => {
          const qty = Number(item.quantity);
          const price = parseEuroInput(item.unitPrice);
          const lineTotal = Number.isInteger(qty) && qty > 0 && price !== null ? qty * price : null;
          return (
            <li
              key={item.key}
              className="flex flex-col gap-3 rounded-[var(--radius-control)] border border-line bg-canvas p-3"
            >
              <div className="flex items-start gap-2">
                <label className="flex flex-1 flex-col gap-1">
                  <span className="sr-only">{t("itemN", { n: index + 1 })}</span>
                  <input
                    ref={focusWhenNew(item.key)}
                    value={item.label}
                    placeholder={t("itemLabelPlaceholder")}
                    maxLength={60}
                    aria-invalid={errorFor(`item.${index}.label`) ? true : undefined}
                    aria-describedby={errorId(item.key, "label", `item.${index}.label`)}
                    onChange={(e) => setItem(item.key, { label: e.target.value })}
                    className="min-h-12 rounded-[var(--radius-control)] border border-line bg-surface px-3 font-medium aria-[invalid=true]:border-owes"
                  />
                </label>
                {draft.items.length > 1 && (
                  <button
                    type="button"
                    aria-label={`${t("removeItem")} ${item.label || index + 1}`}
                    onClick={() => {
                      update({ items: draft.items.filter((i) => i.key !== item.key) });
                      addItemButton.current?.focus();
                    }}
                    className="flex min-h-12 min-w-11 items-center justify-center rounded-full text-ink-muted hover:text-owes"
                  >
                    <CloseIcon size={22} />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-[5rem_1fr] gap-2">
                <label className="flex flex-col gap-1 text-xs font-medium text-ink-muted">
                  {t("quantity")}
                  <input
                    inputMode="numeric"
                    value={item.quantity}
                    aria-invalid={errorFor(`item.${index}.quantity`) ? true : undefined}
                    aria-describedby={errorId(item.key, "quantity", `item.${index}.quantity`)}
                    onChange={(e) => setItem(item.key, { quantity: e.target.value })}
                    className="min-h-12 rounded-[var(--radius-control)] border border-line bg-surface px-3 text-center text-base text-ink aria-[invalid=true]:border-owes"
                  />
                </label>
                <AmountInput
                  label={t("unitPrice")}
                  className="text-xs text-ink-muted"
                  value={item.unitPrice}
                  error={errorFor(`item.${index}.unitPrice`)}
                  onChange={(unitPrice) => setItem(item.key, { unitPrice })}
                />
              </div>
              <FieldError
                id={`${item.key}-label-error`}
                message={errorFor(`item.${index}.label`)}
              />
              <FieldError
                id={`${item.key}-quantity-error`}
                message={errorFor(`item.${index}.quantity`)}
              />
              <Chips
                size="sm"
                label={t("assignedTo")}
                options={chipOptions(participants)}
                selected={item.assignees}
                onChange={(assignees) => setItem(item.key, { assignees })}
              />
              {errorFor(`item.${index}.assignees`) && (
                <p role="alert" className="text-xs font-medium text-owes">
                  {errorFor(`item.${index}.assignees`)}
                </p>
              )}
              {lineTotal !== null && price !== null && (
                <p className="text-right text-xs tabular-nums text-ink-muted">
                  {t("itemTotal", {
                    qty,
                    price: formatCents(price, locale),
                    total: formatCents(lineTotal, locale),
                  })}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      <Button ref={addItemButton} variant="secondary" onClick={addItem}>
        <PlusIcon size={22} />
        {t("addItem")}
      </Button>

      <h3 className="text-sm font-semibold text-ink-muted">{t("extras")}</h3>
      {draft.extras.map((extra, index) => (
        <div
          key={extra.key}
          className="flex flex-col gap-2 rounded-[var(--radius-control)] border border-line bg-canvas p-3"
        >
          {/* Two lines so the label stays usable on 320px screens. */}
          <div className="flex items-start gap-2">
            <input
              value={extra.label}
              aria-label={t("extraN", { n: index + 1 })}
              maxLength={40}
              aria-invalid={errorFor(`extra.${index}.label`) ? true : undefined}
              aria-describedby={errorId(extra.key, "label", `extra.${index}.label`)}
              onChange={(e) => setExtra(extra.key, { label: e.target.value })}
              className="min-h-12 min-w-0 flex-1 rounded-[var(--radius-control)] border border-line bg-surface px-3 font-medium aria-[invalid=true]:border-owes"
            />
            <button
              type="button"
              aria-label={`${t("removeItem")} ${extra.label || index + 1}`}
              onClick={() => {
                update({ extras: draft.extras.filter((x) => x.key !== extra.key) });
                presetsGroup.current?.querySelector("button")?.focus();
              }}
              className="flex min-h-12 min-w-11 items-center justify-center rounded-full text-ink-muted hover:text-owes"
            >
              <CloseIcon size={22} />
            </button>
          </div>
          <div className="flex items-start gap-2">
            <button
              type="button"
              aria-label={t("toggleSign")}
              aria-pressed={isNegative(extra.amount)}
              disabled={!extra.amount.replace("-", "").trim()}
              onClick={() =>
                setExtra(extra.key, {
                  amount: isNegative(extra.amount)
                    ? extra.amount.trim().slice(1)
                    : `-${extra.amount.trim()}`,
                })
              }
              className="flex min-h-12 min-w-12 items-center justify-center rounded-[var(--radius-control)] border border-line bg-surface text-lg font-bold text-ink-muted disabled:opacity-50 aria-pressed:text-owes"
            >
              {isNegative(extra.amount) ? "−" : "+"}
            </button>
            <AmountInput
              ref={focusWhenNew(extra.key)}
              label={`${t("extraAmount")} ${extra.label || index + 1}`}
              hideLabel
              className="min-w-0 flex-1"
              value={extra.amount}
              error={errorFor(`extra.${index}.amount`)}
              onChange={(amount) => setExtra(extra.key, { amount })}
            />
          </div>
          <FieldError id={`${extra.key}-label-error`} message={errorFor(`extra.${index}.label`)} />
          <Segmented<ExtraDistribution>
            label={`${t("distributionLabel")} ${extra.label || index + 1}`}
            value={extra.distribution}
            options={[
              { value: "proportional", label: t("distribution.proportional") },
              { value: "equal", label: t("distribution.equal") },
            ]}
            onChange={(distribution) => setExtra(extra.key, { distribution })}
          />
        </div>
      ))}
      <div ref={presetsGroup} className="flex flex-wrap gap-2">
        {PRESETS.map((preset) => (
          <Button
            key={preset.key}
            variant="ghost"
            className="min-h-11 rounded-full border border-dashed border-line px-3 text-sm"
            onClick={() => {
              const extra = newExtra(t(`extraPresets.${preset.key}`), preset.distribution);
              focusKey.current = extra.key;
              update({
                extras: [
                  ...draft.extras,
                  preset.key === "discount" ? { ...extra, amount: "-" } : extra,
                ],
              });
            }}
          >
            <PlusIcon size={18} />
            {t(`extraPresets.${preset.key}`)}
          </Button>
        ))}
      </div>
      <p className="text-xs text-ink-muted">{t("extraHint")}</p>

      <div className="flex items-baseline justify-between rounded-[var(--radius-control)] bg-brand-50 px-4 py-3">
        <span className="font-semibold">{t("derivedTotal")}</span>
        <span className="text-2xl font-bold tabular-nums">
          {total === null ? "—" : formatCents(total, locale)}
        </span>
      </div>
    </section>
  );
}

const isNegative = (amount: string) => amount.trim().startsWith("-");

function FieldError({ id, message }: { readonly id: string; readonly message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-xs font-medium text-owes">
      {message}
    </p>
  );
}
