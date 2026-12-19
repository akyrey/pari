"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { updateEventAction } from "@/app/actions/events";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { useErrorMessage } from "@/components/ui/use-error-message";
import { useEvent } from "./event-context";

/** Re-mounts on every revision so a remote rename is reflected in the form. */
export function EventSettingsForm() {
  const { event } = useEvent();
  return <EventSettingsFormInner key={event.revision} />;
}

function EventSettingsFormInner() {
  const t = useTranslations("home");
  const tc = useTranslations("common");
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const { token, event, me, readOnly } = useEvent();
  const [name, setName] = useState(event.name);
  const [date, setDate] = useState(event.date);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>();
  const [formError, setFormError] = useState<string>();
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await updateEventAction(token, me?.id ?? null, { name, date });
          setFieldErrors(result.ok ? undefined : result.fieldErrors);
          setFormError(result.ok ? undefined : errorMessage(result.error));
          if (result.ok) router.push(`/e/${token}`);
        });
      }}
    >
      <TextField
        label={t("eventName")}
        value={name}
        maxLength={80}
        disabled={readOnly}
        error={errorMessage(fieldErrors?.name)}
        onChange={(e) => setName(e.target.value)}
      />
      <TextField
        label={t("eventDate")}
        type="date"
        value={date}
        disabled={readOnly}
        error={errorMessage(fieldErrors?.date)}
        onChange={(e) => setDate(e.target.value)}
      />
      {formError && (
        <p role="alert" className="text-sm font-medium text-owes">
          {formError}
        </p>
      )}
      <Button type="submit" disabled={pending || readOnly}>
        {pending ? tc("saving") : tc("save")}
      </Button>
    </form>
  );
}
