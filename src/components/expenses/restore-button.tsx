"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { restoreExpenseAction } from "@/app/actions/expenses";
import { useEvent } from "@/components/event/event-context";
import { Button } from "@/components/ui/button";
import { useErrorMessage } from "@/components/ui/use-error-message";

export function RestoreExpenseButton({
  expenseId,
  title,
}: {
  readonly expenseId: string;
  readonly title: string;
}) {
  const t = useTranslations("expenses");
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const { token, me, readOnly } = useEvent();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  if (readOnly) return null;
  return (
    <div className="flex items-center gap-2">
      <Button
        variant="secondary"
        className="min-h-11 px-3 text-sm"
        disabled={pending}
        aria-label={title ? t("restoreNamed", { title }) : undefined}
        onClick={() =>
          startTransition(async () => {
            const result = await restoreExpenseAction(token, me?.id ?? null, expenseId).catch(
              () => null,
            );
            setError(result?.ok ? undefined : errorMessage(result?.error ?? "network"));
            if (result?.ok) router.refresh();
          })
        }
      >
        {t("restore")}
      </Button>
      {error && (
        <span role="alert" className="text-xs text-owes">
          {error}
        </span>
      )}
    </div>
  );
}
