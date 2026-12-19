"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { archiveEventAction, deleteEventAction, unarchiveEventAction } from "@/app/actions/events";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextField } from "@/components/ui/text-field";
import { useErrorMessage } from "@/components/ui/use-error-message";
import { forgetEvent } from "@/lib/local/storage";
import { useEvent } from "./event-context";

const normalise = (value: string) => value.trim().toLocaleLowerCase("it");

/** Archive / reactivate and permanent delete (SPEC §5.1), on the settings page. */
export function EventLifecycle() {
  const t = useTranslations("lifecycle");
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const { token, event, me } = useEvent();
  const [confirmName, setConfirmName] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const actor = me?.id ?? null;
  const archived = event.status === "archived";
  const nameMatches = normalise(confirmName) === normalise(event.name);

  const run = (action: () => Promise<{ ok: boolean; error?: string }>, after: () => void) => {
    setError(undefined);
    startTransition(async () => {
      const result = await action().catch(() => ({ ok: false, error: "network" }));
      if (!result.ok) {
        setError(errorMessage(result.error));
        return;
      }
      after();
    });
  };

  const toggleArchive = () =>
    run(
      () => (archived ? unarchiveEventAction(token, actor) : archiveEventAction(token, actor)),
      () => router.refresh(),
    );

  const remove = () =>
    run(
      () => deleteEventAction(token, actor, confirmName),
      () => {
        forgetEvent(token);
        router.replace("/");
      },
    );

  return (
    <>
      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{t("archiveTitle")}</h2>
        <p className="text-sm text-ink-muted">{archived ? t("archivedNote") : t("archiveHint")}</p>
        <Button variant="secondary" onClick={toggleArchive} disabled={pending}>
          {archived ? t("unarchive") : t("archive")}
        </Button>
      </Card>

      <Card className="flex flex-col gap-3 border-owes/40">
        <h2 className="text-lg font-semibold text-owes">{t("dangerTitle")}</h2>
        <p className="text-sm text-ink-muted">{t("dangerHint")}</p>
        <form
          className="flex flex-col gap-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (nameMatches) remove();
          }}
        >
          <TextField
            label={t("confirmLabel", { name: event.name })}
            value={confirmName}
            autoComplete="off"
            spellCheck={false}
            maxLength={200}
            onChange={(e) => setConfirmName(e.target.value)}
          />
          <Button type="submit" variant="danger" disabled={pending || !nameMatches}>
            {pending ? t("deleting") : t("deleteForever")}
          </Button>
        </form>
      </Card>

      {error && (
        <p role="alert" className="text-sm font-medium text-owes">
          {error}
        </p>
      )}
    </>
  );
}
