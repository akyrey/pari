"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { deleteAttachmentAction } from "@/app/actions/attachments";
import { useEvent } from "@/components/event/event-context";
import { Button } from "@/components/ui/button";
import { CameraIcon } from "@/components/ui/icons";
import { useErrorMessage } from "@/components/ui/use-error-message";
import type { AttachmentItem } from "@/lib/attachments/item";
import { ATTACHMENTS_PER_EXPENSE } from "@/lib/attachments/limits";
import type { PreparedUpload } from "@/lib/attachments/prepare";
import { AttachmentViewer } from "./attachment-viewer";
import { QueuedTile, StoredTile } from "./tiles";
import { prepareFiles, uploadFiles } from "./upload-deps";

export interface QueuedFile {
  readonly key: string;
  readonly prepared: PreparedUpload;
}

interface AttachmentsSectionProps {
  /** null while creating: files are queued and uploaded right after the expense is saved. */
  readonly expenseId: string | null;
  readonly items: readonly AttachmentItem[];
  readonly queue: readonly QueuedFile[];
  readonly onQueueChange: (queue: readonly QueuedFile[]) => void;
  /** Disables adding and removing; viewing always works (also in read-only events). */
  readonly disabled: boolean;
  /** Lets the editor hold Save/Delete while files are being prepared or uploaded. */
  readonly onBusyChange: (busy: boolean) => void;
  /** Show the "saved, but some receipts failed" notice (after a create). */
  readonly uploadFailed?: boolean;
}

const ACCEPT = "image/*,application/pdf,.heic,.heif";

export function AttachmentsSection({
  expenseId,
  items,
  queue,
  onQueueChange,
  disabled,
  onBusyChange,
  uploadFailed,
}: AttachmentsSectionProps) {
  const t = useTranslations("attachments");
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const { token, me } = useEvent();
  const inputRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [busy, setBusyState] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | undefined>(() =>
    uploadFailed ? t("uploadFailed") : undefined,
  );
  const [viewingId, setViewingId] = useState<string | null>(null);

  const used = items.length + queue.length;
  const slots = ATTACHMENTS_PER_EXPENSE - used;
  const actor = me?.id ?? null;
  const canEdit = !disabled && !busy;

  const setBusy = (value: boolean) => {
    setBusyState(value);
    onBusyChange(value);
  };
  /** Clears first so repeating the same message is announced again. */
  const announce = (message: string) => {
    setStatus("");
    requestAnimationFrame(() => setStatus(message));
  };
  const reportFailures = (failures: readonly string[]) => {
    if (failures.length === 0) return setError(undefined);
    const reason = errorMessage(failures[0]) ?? "";
    setError(t("someFailed", { count: failures.length, reason }));
  };

  const pick = async (files: readonly File[]) => {
    setBusy(true);
    setError(undefined);
    announce(t("uploading"));
    try {
      const { prepared, failures: prepareFailures } = await prepareFiles(files, slots);
      let failures = prepareFailures;
      if (expenseId === null) {
        const added = prepared.map((p) => ({ key: crypto.randomUUID(), prepared: p }));
        onQueueChange([...queue, ...added]);
        if (added.length > 0) announce(t("queued"));
      } else if (prepared.length > 0) {
        const uploadFailures = await uploadFiles(token, actor, expenseId, prepared);
        failures = [...prepareFailures, ...uploadFailures];
        if (uploadFailures.length < prepared.length) announce(t("uploaded"));
        router.refresh();
      }
      reportFailures(failures);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (busy || !window.confirm(t("removeConfirm"))) return;
    setBusy(true);
    const result = await deleteAttachmentAction(token, actor, id).catch(() => null);
    setBusy(false);
    // Close the viewer either way: its modal makes the rest of the page (and alerts) inert.
    setViewingId(null);
    if (!result?.ok) {
      setError(errorMessage(result?.error ?? "network"));
      return;
    }
    announce(t("removed"));
    headingRef.current?.focus();
    router.refresh();
  };

  const viewing = items.find((item) => item.id === viewingId);

  return (
    <section aria-labelledby="attachments-title" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h3
          id="attachments-title"
          ref={headingRef}
          tabIndex={-1}
          className="text-lg font-semibold outline-none"
        >
          {t("title")}
        </h3>
        <span className="text-sm tabular-nums text-ink-muted">
          {used}/{ATTACHMENTS_PER_EXPENSE}
        </span>
      </div>

      {used > 0 && (
        <ul className="grid grid-cols-3 gap-2">
          {items.map((item, index) => (
            <StoredTile
              key={item.id}
              item={item}
              n={index + 1}
              onOpen={() => setViewingId(item.id)}
              onRemove={canEdit ? () => void remove(item.id) : undefined}
            />
          ))}
          {queue.map((file, index) => (
            <QueuedTile
              key={file.key}
              file={file.prepared}
              n={items.length + index + 1}
              onRemove={
                canEdit ? () => onQueueChange(queue.filter((q) => q.key !== file.key)) : undefined
              }
            />
          ))}
        </ul>
      )}

      {!disabled && (
        <>
          {/* aria-disabled keeps focus on the button while busy (disabled would drop it). */}
          <Button
            variant="secondary"
            block
            aria-disabled={busy || slots <= 0}
            className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            onClick={() => {
              if (!busy && slots > 0) inputRef.current?.click();
            }}
          >
            <CameraIcon size={24} />
            {busy ? t("uploading") : t("add")}
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            multiple
            hidden
            data-testid="attachment-input"
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = "";
              if (files.length > 0) void pick(files);
            }}
          />
          <p className="text-sm text-ink-muted">
            {slots <= 0
              ? t("full", { max: ATTACHMENTS_PER_EXPENSE })
              : t("hint", { max: ATTACHMENTS_PER_EXPENSE })}
          </p>
        </>
      )}

      <p aria-live="polite" className="sr-only">
        {status}
      </p>
      {error && (
        <p role="alert" className="text-sm font-medium text-owes">
          {error}
        </p>
      )}

      {viewing?.url && (
        <AttachmentViewer
          url={viewing.url}
          title={t("viewerTitle", { n: items.indexOf(viewing) + 1, total: items.length })}
          deleteLabel={t("remove", { n: items.indexOf(viewing) + 1 })}
          onClose={() => setViewingId(null)}
          onDelete={disabled ? undefined : () => void remove(viewing.id)}
        />
      )}
    </section>
  );
}
