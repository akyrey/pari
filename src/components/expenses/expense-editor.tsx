"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  createExpenseAction,
  deleteExpenseAction,
  updateExpenseAction,
} from "@/app/actions/expenses";
import { AttachmentsSection, type QueuedFile } from "@/components/attachments/attachments-section";
import { uploadFiles } from "@/components/attachments/upload-deps";
import { useEvent } from "@/components/event/event-context";
import { useLeaveGuard } from "@/components/event/use-leave-guard";
import { AmountInput } from "@/components/ui/amount-input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChevronLeftIcon, TrashIcon } from "@/components/ui/icons";
import { Segmented } from "@/components/ui/segmented";
import { TextField } from "@/components/ui/text-field";
import { useErrorMessage } from "@/components/ui/use-error-message";
import type { Locale } from "@/i18n/locale";
import type { AttachmentItem } from "@/lib/attachments/item";
import { formatCents } from "@/lib/format/money-format";
import type { Expense, SplitMode } from "@/lib/money/types";
import {
  buildInput,
  draftFromRecord,
  draftTotalCents,
  emptyDraft,
  mapServerErrors,
  previewShares,
  type ExpenseDraft,
} from "./draft";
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
  readonly attachments?: readonly AttachmentItem[];
  /** Set after a create whose queued receipts did not all upload. */
  readonly uploadFailed?: boolean;
}

export function ExpenseEditor({ record, attachments = [], uploadFailed }: ExpenseEditorProps) {
  const t = useTranslations("expenses");
  const locale = useLocale() as Locale;
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const { token, event, participants, me, readOnly, setUnsavedChanges } = useEvent();
  const guardLeave = useLeaveGuard();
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
  const conflictRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (conflictVersion === null) return;
    conflictRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    conflictRef.current?.focus();
  }, [conflictVersion]);

  const [dirty, setDirty] = useState(false);
  const update = (patch: Partial<ExpenseDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setDirty(true);
  };
  const [queue, setQueue] = useState<readonly QueuedFile[]>([]);
  const [attachmentsBusy, setAttachmentsBusy] = useState(false);
  const updateQueue = (next: readonly QueuedFile[]) => {
    setQueue(next);
    setDirty(true);
  };

  // Warn before a reload or tab close would throw away typed changes, and let in-app links
  // (header, Back) ask too.
  useEffect(() => {
    setUnsavedChanges(dirty);
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      setUnsavedChanges(false);
    };
  }, [dirty, setUnsavedChanges]);

  // A pristine new expense follows the visitor's family ("paid by me"); typed drafts are kept.
  const [draftOwner, setDraftOwner] = useState(me?.id ?? null);
  if (!record && !dirty && (me?.id ?? null) !== draftOwner) {
    setDraftOwner(me?.id ?? null);
    setDraft(emptyDraft(participants, me?.id ?? null, event.date));
  }
  const errorFor = (key: string) => errorMessage(errors[key]);
  const preview = useMemo(() => previewShares(draft, participants), [draft, participants]);
  const back = `/e/${token}`;
  const liveTotal = draftTotalCents(draft);
  const saveLabel = (
    <>
      <span className="whitespace-nowrap">{t("save")}</span>
      {liveTotal !== null && liveTotal > 0 && (
        <span className="truncate whitespace-nowrap text-sm tabular-nums">
          · {formatCents(liveTotal, locale)}
        </span>
      )}
    </>
  );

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
      const result = await (
        record
          ? updateExpenseAction(token, actor, record.expense.id, expectedVersion, built.input)
          : createExpenseAction(token, actor, built.input)
      ).catch(() => null);
      if (!result) {
        setFormError(errorMessage("network"));
        return;
      }
      if (result.ok) {
        const createdId = "id" in result.data ? result.data.id : null;
        // Stay "dirty" (leave guard on) until queued receipts are uploaded too.
        const failed = createdId !== null && (await uploadQueued(createdId));
        setDirty(false);
        router.push(failed ? `${back}/expense/${createdId}?receipts=failed` : back);
        router.refresh();
        return;
      }
      if (result.error === "conflict") {
        setConflictVersion(Number(result.details?.currentVersion));
        router.refresh();
        return;
      }
      setErrors(mapServerErrors(result.fieldErrors, draft));
      setFormError(errorMessage(result.error));
    });
  };

  /** Uploads receipts picked before the expense existed; true if any failed. */
  const uploadQueued = async (expenseId: string) => {
    if (queue.length === 0) return false;
    const files = queue.map((file) => file.prepared);
    return (await uploadFiles(token, me?.id ?? null, expenseId, files)).length > 0;
  };

  // The "?receipts=failed" notice is shown once; drop it so a reload does not repeat it.
  useEffect(() => {
    if (uploadFailed && record) {
      router.replace(`${back}/expense/${record.expense.id}`, { scroll: false });
    }
  }, [uploadFailed, record, router, back]);

  const remove = () => {
    if (!record) return;
    startTransition(async () => {
      const result = await deleteExpenseAction(token, me?.id ?? null, record.expense.id).catch(
        () => null,
      );
      if (!result?.ok) {
        setFormError(errorMessage(result?.error ?? "network"));
        return;
      }
      router.push(`${back}?deleted=${record.expense.id}`);
      router.refresh();
    });
  };

  const latestArrived = record !== undefined && record.version === conflictVersion;
  const showLatest = () => {
    if (!record || !latestArrived) return;
    setDraft(draftFromRecord(record.expense, record.date, participants));
    setBaseVersion(record.version);
    setDirty(false);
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
          onClick={guardLeave}
          className="flex min-h-11 min-w-11 items-center justify-center rounded-full hover:bg-brand-50"
        >
          <ChevronLeftIcon size={26} />
        </Link>
        <h2 className="text-2xl font-bold">{record ? t("edit") : t("new")}</h2>
      </div>

      {conflictVersion !== null && (
        <Card
          ref={conflictRef}
          tabIndex={-1}
          role="alert"
          className="flex flex-col gap-3 border-warn outline-none"
        >
          <p className="font-semibold">{t("conflictTitle")}</p>
          <p className="text-sm text-ink-muted">{t("conflictBody")}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={showLatest} disabled={pending || !latestArrived}>
              {t("showLatest")}
            </Button>
            <Button
              disabled={pending}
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

      {readOnly && (
        <p role="status" className="text-sm font-medium text-ink-muted">
          {t("readOnlyNote")}
        </p>
      )}

      <fieldset disabled={readOnly || pending} className="flex min-w-0 flex-col gap-5">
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
      </fieldset>

      {/* Outside the fieldset: photos stay viewable while saving and in read-only events. */}
      <Card>
        <AttachmentsSection
          expenseId={record?.expense.id ?? null}
          items={attachments}
          queue={queue}
          onQueueChange={updateQueue}
          disabled={readOnly || pending}
          onBusyChange={setAttachmentsBusy}
          uploadFailed={uploadFailed}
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

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface/95 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
        <div className="mx-auto flex max-w-md items-center gap-2 px-4">
          {record && !readOnly && (
            <Button
              variant="danger"
              onClick={remove}
              disabled={pending || attachmentsBusy}
              aria-label={t("delete")}
            >
              <TrashIcon size={22} />
            </Button>
          )}
          <Button type="submit" block disabled={pending || readOnly || attachmentsBusy}>
            {saveLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}
