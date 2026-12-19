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
import { uploadPrepared } from "@/lib/attachments/upload";
import { AttachmentViewer } from "./attachment-viewer";
import { QueuedTile, StoredTile } from "./tiles";
import { prepareFiles, uploadDeps } from "./upload-deps";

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
  readonly disabled: boolean;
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
  uploadFailed,
}: AttachmentsSectionProps) {
  const t = useTranslations("attachments");
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const { token, me } = useEvent();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | undefined>(() =>
    uploadFailed ? t("uploadFailed") : undefined,
  );
  const [viewingId, setViewingId] = useState<string | null>(null);

  const used = items.length + queue.length;
  const slots = ATTACHMENTS_PER_EXPENSE - used;
  const actor = me?.id ?? null;

  const upload = async (prepared: readonly PreparedUpload[], id: string) => {
    setStatus(t("uploading"));
    const deps = uploadDeps(token, actor);
    for (const file of prepared) {
      const outcome = await uploadPrepared(id, file, deps);
      if (!outcome.ok) return outcome.error;
    }
    return undefined;
  };

  const pick = async (files: readonly File[]) => {
    setBusy(true);
    setError(undefined);
    try {
      const { prepared, error: prepareError } = await prepareFiles(files, slots);
      let failure = prepareError;
      if (expenseId === null) {
        const added = prepared.map((p) => ({ key: crypto.randomUUID(), prepared: p }));
        onQueueChange([...queue, ...added]);
      } else if (prepared.length > 0) {
        failure = (await upload(prepared, expenseId)) ?? failure;
        router.refresh();
      }
      setError(failure ? errorMessage(failure) : undefined);
      setStatus(failure ? "" : prepared.length > 0 && expenseId ? t("uploaded") : "");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm(t("removeConfirm"))) return;
    setBusy(true);
    const result = await deleteAttachmentAction(token, actor, id).catch(() => null);
    setBusy(false);
    if (!result?.ok) {
      setError(errorMessage(result?.error ?? "network"));
      return;
    }
    setViewingId(null);
    setStatus(t("removed"));
    router.refresh();
  };

  const viewing = items.find((item) => item.id === viewingId);
  const canEdit = !disabled && !busy;

  return (
    <section aria-labelledby="attachments-title" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h3 id="attachments-title" className="text-lg font-semibold">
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
          <Button
            variant="secondary"
            block
            disabled={busy || slots <= 0}
            onClick={() => inputRef.current?.click()}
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
          onClose={() => setViewingId(null)}
          onDelete={canEdit ? () => void remove(viewing.id) : undefined}
        />
      )}
    </section>
  );
}
