"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { restoreExpenseAction } from "@/app/actions/expenses";
import { useEvent } from "@/components/event/event-context";
import { useErrorMessage } from "@/components/ui/use-error-message";

const TOAST_MS = 12_000;

/** "Spesa eliminata · Annulla" shown after a delete (the deleted id arrives as ?deleted=). */
export function UndoToast({
  expenseId,
  title,
}: {
  readonly expenseId: string;
  readonly title: string;
}) {
  const t = useTranslations("expenses");
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const pathname = usePathname();
  const { token, me } = useEvent();
  const [error, setError] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [pending, startTransition] = useTransition();

  // The timer pauses while the toast is hovered or focused so everyone can reach "Undo".
  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => router.replace(pathname, { scroll: false }), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [router, pathname, paused]);

  const undo = () =>
    startTransition(async () => {
      const result = await restoreExpenseAction(token, me?.id ?? null, expenseId).catch(() => null);
      if (!result?.ok) {
        setError(errorMessage(result?.error ?? "network") ?? null);
        return;
      }
      router.replace(pathname, { scroll: false });
      router.refresh();
    });

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="fixed inset-x-4 bottom-24 z-20 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-canvas shadow-2xl"
    >
      <p role={error ? "alert" : "status"} className="flex-1 text-sm">
        {error ?? t("deleted", { title })}
      </p>
      <button
        type="button"
        onClick={undo}
        disabled={pending}
        className="min-h-11 rounded-full px-4 text-sm font-bold text-brand-500 hover:bg-white/10"
      >
        {t("undo")}
      </button>
    </div>
  );
}
