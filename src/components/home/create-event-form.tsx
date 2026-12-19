"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { createEventAction } from "@/app/actions/events";
import {
  FamilyFields,
  profileToDraft,
  type FamilyDraft,
} from "@/components/families/family-fields";
import { familyFieldErrors, toFamilyInput } from "@/components/families/family-input";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { useErrorMessage } from "@/components/ui/use-error-message";
import { useIsClient } from "@/components/ui/use-is-client";
import { getProfile, setProfile } from "@/lib/local/storage";

function today(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export function CreateEventForm() {
  // Mount the form only on the client so the local profile can pre-fill it without an effect.
  return useIsClient() ? <CreateEventFormInner /> : null;
}

function CreateEventFormInner() {
  const t = useTranslations("home");
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [date, setDate] = useState(today);
  const [family, setFamily] = useState<FamilyDraft>(() => profileToDraft(getProfile()));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>();
  const [formError, setFormError] = useState<string>();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    startTransition(async () => {
      const result = await createEventAction({ name, date, family: toFamilyInput(family) });
      if (!result.ok) {
        setFieldErrors(result.fieldErrors);
        setFormError(errorMessage(result.error));
        return;
      }
      if (!getProfile() && family.name.trim()) {
        setProfile({
          name: family.name.trim(),
          weight: Number(family.weight.replace(",", ".")) || 1,
          satispayLink: family.satispayLink.trim() || undefined,
        });
      }
      router.push(`/e/${result.data.token}`);
    });
  };

  const translate = (code: string) => errorMessage(code);
  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <TextField
        label={t("eventName")}
        placeholder={t("eventNamePlaceholder")}
        value={name}
        maxLength={80}
        required
        error={fieldErrors?.name ? translate(fieldErrors.name) : undefined}
        onChange={(e) => setName(e.target.value)}
      />
      <TextField
        label={t("eventDate")}
        type="date"
        value={date}
        required
        error={fieldErrors?.date ? translate(fieldErrors.date) : undefined}
        onChange={(e) => setDate(e.target.value)}
      />
      <fieldset className="flex flex-col gap-3 rounded-[var(--radius-control)] border border-line p-3">
        <legend className="px-1 text-sm font-semibold text-ink-muted">{t("yourFamily")}</legend>
        <FamilyFields
          idPrefix="create-family"
          value={family}
          onChange={setFamily}
          errors={familyFieldErrors(fieldErrors, translate, "family.")}
        />
      </fieldset>
      {formError && (
        <p role="alert" className="text-sm font-medium text-owes">
          {formError}
        </p>
      )}
      <Button type="submit" block disabled={pending}>
        {pending ? t("creating") : t("create")}
      </Button>
    </form>
  );
}
