"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { addFamilyAction } from "@/app/actions/events";
import {
  EMPTY_FAMILY,
  FamilyFields,
  profileToDraft,
  type FamilyDraft,
} from "@/components/families/family-fields";
import { familyFieldErrors, toFamilyInput } from "@/components/families/family-input";
import { Button } from "@/components/ui/button";
import { PlusIcon } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/sheet";
import { useErrorMessage } from "@/components/ui/use-error-message";
import { getProfile } from "@/lib/local/storage";
import { useEvent } from "./event-context";

interface IdentityPickerProps {
  readonly open: boolean;
  readonly dismissible: boolean;
  readonly onClose: () => void;
}

/** "Who are you?" on first open: pick a family or create a new one. */
export function IdentityPicker({ open, dismissible, onClose }: IdentityPickerProps) {
  const t = useTranslations("event");
  const tc = useTranslations("common");
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const { token, participants, setMe, readOnly } = useEvent();
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<FamilyDraft>(EMPTY_FAMILY);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>();
  const [formError, setFormError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const reset = () => {
    setCreating(false);
    setFieldErrors(undefined);
    setFormError(undefined);
  };

  const close = () => {
    reset();
    onClose();
  };

  const choose = (participantId: string) => {
    setMe(participantId);
    close();
  };

  const create = (event: React.FormEvent) => {
    event.preventDefault();
    startTransition(async () => {
      const result = await addFamilyAction(token, null, toFamilyInput(draft), true);
      if (!result.ok) {
        setFieldErrors(result.fieldErrors);
        setFormError(errorMessage(result.error));
        return;
      }
      // Pending until the refreshed participant list includes the new family.
      setMe(result.data.id, { pending: true });
      close();
      router.refresh();
    });
  };

  return (
    <Sheet
      open={open}
      title={t("whoAreYou")}
      onClose={close}
      dismissible={dismissible}
      closeLabel={tc("close")}
    >
      <p className="text-sm text-ink-muted">{t("whoAreYouHint")}</p>
      {!creating ? (
        <ul className="flex flex-col gap-2">
          {participants.map((p) => (
            <li key={p.id}>
              <Button
                variant="secondary"
                block
                className="justify-start text-lg"
                onClick={() => choose(p.id)}
              >
                <span
                  aria-hidden="true"
                  className="flex size-8 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-700"
                >
                  {p.name.slice(0, 1).toUpperCase()}
                </span>
                {p.name}
              </Button>
            </li>
          ))}
          {!readOnly && (
            <li>
              <Button
                variant="ghost"
                block
                onClick={() => {
                  setDraft(profileToDraft(getProfile()));
                  setCreating(true);
                }}
              >
                <PlusIcon size={22} />
                {t("imNew")}
              </Button>
            </li>
          )}
        </ul>
      ) : (
        <form onSubmit={create} className="flex flex-col gap-4" noValidate>
          <FamilyFields
            idPrefix="identity"
            value={draft}
            onChange={setDraft}
            errors={familyFieldErrors(fieldErrors, errorMessage)}
          />
          {formError && (
            <p role="alert" className="text-sm font-medium text-owes">
              {formError}
            </p>
          )}
          <div className="flex gap-2">
            <Button variant="secondary" onClick={reset}>
              {tc("cancel")}
            </Button>
            <Button type="submit" block disabled={pending}>
              {pending ? tc("saving") : tc("add")}
            </Button>
          </div>
        </form>
      )}
    </Sheet>
  );
}
