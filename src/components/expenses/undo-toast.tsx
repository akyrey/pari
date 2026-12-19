"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { restoreExpenseAction } from "@/app/actions/expenses";
import { useEvent } from "@/components/event/event-context";
import { useErrorMessage } from "@/components/ui/use-error-message";

const TOAST_MS = 8_000;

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
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const timer = window.setTimeout(() => router.replace(pathname, { scroll: false }), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [router, pathname]);

  const undo = () =>
    startTransition(async () => {
      const result = await restoreExpenseAction(token, me?.id ?? null, expenseId);
      if (!result.ok) {
        setMessage(errorMessage(result.error) ?? null);
        return;
      }
      router.replace(pathname, { scroll: false });
      router.refresh();
    });

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-24 z-20 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-canvas shadow-2xl"
    >
      <p className="flex-1 text-sm">{message ?? t("deleted", { title })}</p>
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
