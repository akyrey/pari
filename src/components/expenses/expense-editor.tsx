"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useMemo, useState, useTransition } from "react";
import {
  createExpenseAction,
  deleteExpenseAction,
  updateExpenseAction,
} from "@/app/actions/expenses";
import { useEvent } from "@/components/event/event-context";
import { AmountInput } from "@/components/ui/amount-input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChevronLeftIcon, TrashIcon } from "@/components/ui/icons";
import { Segmented } from "@/components/ui/segmented";
import { TextField } from "@/components/ui/text-field";
import { useErrorMessage } from "@/components/ui/use-error-message";
import type { Expense, SplitMode } from "@/lib/money/types";
import { buildInput, draftFromRecord, emptyDraft, previewShares, type ExpenseDraft } from "./draft";
import { ItemizedSection } from "./itemized-section";
import { EqualSection, ExactSection, PayersSection } from "./sections";
import { SharePreview } from "./share-preview";

export interface EditableExpense {
  readonly expense: Expense;
  readonly date: string;
  readonly version: number;
}

interface ExpenseEditorProps {
  /** Latest server copy when editing; refreshed by polling. */
  readonly record?: EditableExpense;
}

export function ExpenseEditor({ record }: ExpenseEditorProps) {
  const t = useTranslations("expenses");
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const { token, event, participants, me, readOnly } = useEvent();
  const [draft, setDraft] = useState<ExpenseDraft>(() =>
    record
      ? draftFromRecord(record.expense, record.date, participants)
      : emptyDraft(participants, me?.id ?? null, event.date),
  );
  const [baseVersion, setBaseVersion] = useState(record?.version ?? 0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [conflictVersion, setConflictVersion] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();

  const update = (patch: Partial<ExpenseDraft>) =>
    setDraft((current) => ({ ...current, ...patch }));
  const errorFor = (key: string) => errorMessage(errors[key]);
  const preview = useMemo(() => previewShares(draft, participants), [draft, participants]);
  const back = `/e/${token}`;

  const save = (expectedVersion = baseVersion) => {
    const built = buildInput(draft);
    if (!built.ok) {
      setErrors(built.errors);
      setFormError(errorMessage("invalid_input"));
      return;
    }
    setErrors({});
    startTransition(async () => {
      const actor = me?.id ?? null;
      const result = record
        ? await updateExpenseAction(token, actor, record.expense.id, expectedVersion, built.input)
        : await createExpenseAction(token, actor, built.input);
      if (result.ok) {
        router.push(back);
        router.refresh();
        return;
      }
      if (result.error === "conflict") {
        setConflictVersion(Number(result.details?.currentVersion));
        router.refresh();
        return;
      }
      setErrors(result.fieldErrors ?? {});
      setFormError(errorMessage(result.error));
    });
  };

  const remove = () => {
    if (!record) return;
    startTransition(async () => {
      const result = await deleteExpenseAction(token, me?.id ?? null, record.expense.id);
      if (!result.ok) {
        setFormError(errorMessage(result.error));
        return;
      }
      router.push(`${back}?deleted=${record.expense.id}`);
      router.refresh();
    });
  };

  const showLatest = () => {
    if (!record) return;
    setDraft(draftFromRecord(record.expense, record.date, participants));
    setBaseVersion(record.version);
    setConflictVersion(null);
    setFormError(undefined);
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="flex items-center gap-2">
        <Link
          href={back}
          aria-label={t("back")}
          className="flex min-h-11 min-w-11 items-center justify-center rounded-full hover:bg-brand-50"
        >
          <ChevronLeftIcon size={26} />
        </Link>
        <h2 className="text-2xl font-bold">{record ? t("edit") : t("new")}</h2>
      </div>

      {conflictVersion !== null && (
        <Card role="alert" className="flex flex-col gap-3 border-warn">
          <p className="font-semibold">{t("conflictTitle")}</p>
          <p className="text-sm text-ink-muted">{t("conflictBody")}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={showLatest}>
              {t("showLatest")}
            </Button>
            <Button
              onClick={() => {
                setBaseVersion(conflictVersion);
                setConflictVersion(null);
                save(conflictVersion);
              }}
            >
              {t("overwrite")}
            </Button>
          </div>
        </Card>
      )}

      <Card className="flex flex-col gap-4">
        <TextField
          label={t("title")}
          placeholder={t("titlePlaceholder")}
          value={draft.title}
          maxLength={80}
          error={errorFor("title")}
          onChange={(e) => update({ title: e.target.value })}
        />
        <TextField
          label={t("date")}
          type="date"
          value={draft.date}
          error={errorFor("date")}
          onChange={(e) => update({ date: e.target.value })}
        />
      </Card>

      <Card className="flex flex-col gap-4">
        <Segmented<SplitMode>
          label={t("mode")}
          value={draft.splitMode}
          options={[
            { value: "equal", label: t("modes.equal") },
            { value: "exact", label: t("modes.exact") },
            { value: "itemized", label: t("modes.itemized") },
          ]}
          onChange={(splitMode) => update({ splitMode })}
        />
        {draft.splitMode !== "itemized" && (
          <AmountInput
            label={t("total")}
            large
            value={draft.total}
            error={errorFor("total")}
            onChange={(total) => update({ total })}
          />
        )}
        {draft.splitMode === "equal" && (
          <EqualSection
            draft={draft}
            update={update}
            participants={participants}
            errorFor={errorFor}
          />
        )}
        {draft.splitMode === "exact" && (
          <ExactSection
            draft={draft}
            update={update}
            participants={participants}
            errorFor={errorFor}
          />
        )}
        {draft.splitMode === "itemized" && (
          <ItemizedSection
            draft={draft}
            update={update}
            participants={participants}
            errorFor={errorFor}
            meId={me?.id ?? null}
          />
        )}
      </Card>

      <Card className="flex flex-col gap-4">
        <PayersSection
          draft={draft}
          update={update}
          participants={participants}
          errorFor={errorFor}
          meId={me?.id ?? null}
        />
      </Card>

      <SharePreview
        preview={preview}
        participants={participants}
        meId={me?.id ?? null}
        translateError={errorMessage}
      />

      {formError && (
        <p role="alert" className="text-sm font-medium text-owes">
          {formError}
        </p>
      )}

      <div className="sticky bottom-20 z-10 flex gap-2 pt-2">
        {record && !readOnly && (
          <Button variant="danger" onClick={remove} disabled={pending} aria-label={t("delete")}>
            <TrashIcon size={22} />
          </Button>
        )}
        <Button type="submit" block disabled={pending || readOnly} className="shadow-lg">
          {t("save")}
        </Button>
      </div>
    </form>
  );
}
