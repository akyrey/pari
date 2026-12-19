"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { CloseIcon, TrashIcon } from "@/components/ui/icons";

interface AttachmentViewerProps {
  readonly url: string;
  readonly title: string;
  readonly deleteLabel: string;
  readonly onClose: () => void;
  /** Absent when the event is read-only. */
  readonly onDelete?: () => void;
}

const ROUND_BUTTON =
  "flex min-h-12 min-w-12 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white";

/** Full-screen photo viewer on a native modal <dialog> (focus trap, Escape, focus return). */
export function AttachmentViewer({
  url,
  title,
  deleteLabel,
  onClose,
  onDelete,
}: AttachmentViewerProps) {
  const t = useTranslations("attachments");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    // Start on Close, not on the destructive Delete button that comes first in the DOM.
    closeRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-label={title}
      // A close queued by Strict Mode's effect re-run arrives while the dialog is open again.
      onClose={() => {
        if (!dialogRef.current?.open) onClose();
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none overscroll-contain bg-black/95 p-0 backdrop:bg-black/80"
    >
      <div className="flex h-full flex-col pb-[env(safe-area-inset-bottom)]">
        <div className="flex items-center justify-between gap-2 px-3 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-white">
          <p className="text-base font-semibold">{title}</p>
          <div className="flex gap-2">
            {onDelete && (
              <button
                type="button"
                className={ROUND_BUTTON}
                onClick={onDelete}
                aria-label={deleteLabel}
              >
                <TrashIcon size={24} />
              </button>
            )}
            <button
              ref={closeRef}
              type="button"
              className={ROUND_BUTTON}
              onClick={() => dialogRef.current?.close()}
              aria-label={t("close")}
            >
              <CloseIcon size={24} />
            </button>
          </div>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center p-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived private URL */}
          <img src={url} alt={title} className="max-h-full max-w-full object-contain" />
        </div>
      </div>
    </dialog>
  );
}
