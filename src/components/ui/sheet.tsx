"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { CloseIcon } from "./icons";

interface SheetProps {
  readonly open: boolean;
  readonly title: string;
  readonly onClose: () => void;
  readonly closeLabel: string;
  readonly children: ReactNode;
  /** When false the sheet is a required choice: Escape and native closes are undone. */
  readonly dismissible?: boolean;
}

/** Bottom sheet on phones, centred dialog on larger screens. Built on <dialog> for focus/escape. */
export function Sheet({
  open,
  title,
  onClose,
  closeLabel,
  children,
  dismissible = true,
}: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) onClose();
      }}
      onClose={() => {
        // Browsers may close a dialog despite preventDefault (e.g. a second Escape).
        if (!open) return;
        if (dismissible) onClose();
        else ref.current?.showModal();
      }}
      className="fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none rounded-t-[1.5rem] bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/45 sm:inset-0 sm:m-auto sm:max-w-md sm:rounded-[var(--radius-card)]"
    >
      <div className="flex max-h-[88dvh] flex-col gap-4 overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div
          aria-hidden="true"
          className="mx-auto -mt-2 h-1.5 w-10 rounded-full bg-line sm:hidden"
        />
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-xl font-semibold">{title}</h2>
          {dismissible && (
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-ink-muted hover:bg-brand-50"
              aria-label={closeLabel}
            >
              <CloseIcon size={24} />
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  );
}
