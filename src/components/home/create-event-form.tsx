"use client";

import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useState, useSyncExternalStore, useTransition } from "react";
import { createEventAction } from "@/app/actions/events";
import { Turnstile, TURNSTILE_SITE_KEY } from "./turnstile";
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
import { getProfile, profileSnapshot, setProfile, subscribeProfile } from "@/lib/local/storage";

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
  const format = useFormatter();
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [date, setDate] = useState(today);
  const [family, setFamily] = useState<FamilyDraft>(() => profileToDraft(getProfile()));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>();
  const [editingFamily, setEditingFamily] = useState(() => getProfile() === null);

  // A profile saved below (or in another tab) replaces the family here unless it was typed in.
  const storedProfile = useSyncExternalStore(subscribeProfile, profileSnapshot, () => null);
  const [familyTouched, setFamilyTouched] = useState(false);
  const [seenProfile, setSeenProfile] = useState(storedProfile);
  if (storedProfile !== seenProfile) {
    setSeenProfile(storedProfile);
    const profile = getProfile();
    if (profile && !familyTouched) {
      setFamily(profileToDraft(profile));
      setEditingFamily(false);
    }
  }
  const hasFamilyErrors = Object.keys(fieldErrors ?? {}).some((key) => key.startsWith("family."));
  const showFamilyFields = editingFamily || hasFamilyErrors || !family.name.trim();
  const [formError, setFormError] = useState<string>();
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const awaitingCaptcha = TURNSTILE_SITE_KEY !== "" && captchaToken === null;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    startTransition(async () => {
      const result = await createEventAction(
        { name, date, family: toFamilyInput(family) },
        captchaToken ?? "",
      ).catch(() => ({ ok: false as const, error: "network", fieldErrors: undefined }));
      if (!result.ok) {
        // Turnstile tokens are single-use: get a fresh one for the next attempt.
        setCaptchaReset((n) => n + 1);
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
      {showFamilyFields ? (
        <fieldset className="flex flex-col gap-3 rounded-[var(--radius-control)] border border-line p-3">
          <legend className="px-1 text-sm font-semibold text-ink-muted">{t("yourFamily")}</legend>
          <FamilyFields
            idPrefix="create-family"
            value={family}
            onChange={(next) => {
              setFamily(next);
              setFamilyTouched(true);
            }}
            errors={familyFieldErrors(fieldErrors, translate, "family.")}
          />
        </fieldset>
      ) : (
        <div className="flex items-center gap-3 rounded-[var(--radius-control)] bg-brand-50 px-3 py-2">
          <span
            aria-hidden="true"
            className="flex size-9 items-center justify-center rounded-full bg-brand-600 font-bold text-on-brand"
          >
            {family.name.trim().charAt(0).toUpperCase()}
          </span>
          <p className="min-w-0 flex-1 text-sm">
            <span className="block truncate font-semibold">
              {t("asFamily", {
                name: family.name.trim(),
                weight: format.number(Number(family.weight.replace(",", ".")) || 1),
              })}
            </span>
            {family.satispayLink.trim() && (
              <span className="text-ink-muted">{t("satispayOn")}</span>
            )}
          </p>
          <Button
            variant="ghost"
            className="min-h-11 text-sm"
            onClick={() => {
              setEditingFamily(true);
              // The summary (and this button) unmounts: move focus to the first family field.
              requestAnimationFrame(() => document.getElementById("create-family-name")?.focus());
            }}
          >
            {t("editFamily")}
          </Button>
        </div>
      )}
      {formError && (
        <p role="alert" className="text-sm font-medium text-owes">
          {formError}
        </p>
      )}
      <Turnstile
        onToken={setCaptchaToken}
        resetKey={captchaReset}
        onError={() => setFormError(errorMessage("captcha_unavailable"))}
      />
      <Button type="submit" block disabled={pending || awaitingCaptcha}>
        {pending ? t("creating") : t("create")}
      </Button>
    </form>
  );
}
