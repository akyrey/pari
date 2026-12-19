"use client";

import { useEffect, useRef, type ReactNode } from "react";

interface SheetProps {
  readonly open: boolean;
  readonly title: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
  /** Hide the close button (e.g. a required choice). */
  readonly dismissible?: boolean;
  readonly closeLabel?: string;
}

/** Bottom sheet on phones, centred dialog on larger screens. Built on <dialog> for focus/escape. */
export function Sheet({
  open,
  title,
  onClose,
  children,
  dismissible = true,
  closeLabel = "Chiudi",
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
      className="fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none rounded-t-[var(--radius-card)] bg-surface p-0 text-ink backdrop:bg-black/40 sm:inset-0 sm:m-auto sm:max-w-md sm:rounded-[var(--radius-card)]"
    >
      <div className="flex max-h-[85dvh] flex-col gap-4 overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          {dismissible && (
            <button
              type="button"
              onClick={onClose}
              className="min-h-10 min-w-10 rounded-full text-2xl leading-none text-ink-muted hover:bg-brand-50"
              aria-label={closeLabel}
            >
              ×
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  );
}
