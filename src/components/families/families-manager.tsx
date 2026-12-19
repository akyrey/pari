"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { addFamilyAction, removeFamilyAction, updateFamilyAction } from "@/app/actions/events";
import { useEvent, type EventParticipant } from "@/components/event/event-context";
import { Button } from "@/components/ui/button";
import { PencilIcon, PlusIcon, TrashIcon } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/sheet";
import { useErrorMessage } from "@/components/ui/use-error-message";
import { EMPTY_FAMILY, FamilyFields, type FamilyDraft } from "./family-fields";
import { familyFieldErrors, toFamilyInput } from "./family-input";

type Editing = { mode: "add" } | { mode: "edit"; participant: EventParticipant } | null;

const SATISPAY_QR_PREFIX = "https://web.satispay.com/download/qrcode/";

export function FamiliesManager() {
  const t = useTranslations("family");
  const tc = useTranslations("common");
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const { token, participants, me, setMe, readOnly } = useEvent();
  const [sheetTitle, setSheetTitle] = useState("");
  const [editing, setEditing] = useState<Editing>(null);
  const [draft, setDraft] = useState<FamilyDraft>(EMPTY_FAMILY);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>();
  const [formError, setFormError] = useState<string>();
  const [listError, setListError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const open = (next: Editing) => {
    setEditing(next);
    setSheetTitle(next?.mode === "edit" ? t("editTitle") : t("addTitle"));
    setFieldErrors(undefined);
    setFormError(undefined);
    setDraft(
      next?.mode === "edit"
        ? {
            name: next.participant.name,
            weight: String(next.participant.weight),
            satispayLink: next.participant.satispayId
              ? `${SATISPAY_QR_PREFIX}${next.participant.satispayId}`
              : "",
          }
        : EMPTY_FAMILY,
    );
  };

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    startTransition(async () => {
      const input = toFamilyInput(draft);
      const result =
        editing.mode === "add"
          ? await addFamilyAction(token, me?.id ?? null, input)
          : await updateFamilyAction(token, me?.id ?? null, editing.participant.id, input);
      if (!result.ok) {
        setFieldErrors(result.fieldErrors);
        setFormError(errorMessage(result.error));
        return;
      }
      setEditing(null);
      router.refresh();
    });
  };

  const remove = (participant: EventParticipant) => {
    const isMe = participant.id === me?.id;
    const question = t(isMe ? "removeSelfConfirm" : "removeConfirm", { name: participant.name });
    if (!window.confirm(question)) return;
    startTransition(async () => {
      const result = await removeFamilyAction(token, me?.id ?? null, participant.id);
      setListError(result.ok ? undefined : errorMessage(result.error));
      if (!result.ok) return;
      if (isMe) setMe(null);
      router.refresh();
    });
  };

  return (
    <>
      <ul className="flex flex-col gap-2">
        {participants.map((p) => (
          <li
            key={p.id}
            className="flex items-center gap-3 rounded-[var(--radius-control)] border border-line bg-surface p-3"
          >
            <div
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-100 font-bold text-brand-700"
              aria-hidden="true"
            >
              {p.name.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">
                {p.name}{" "}
                {me?.id === p.id && (
                  <span className="text-xs font-medium text-brand-700">({t("you")})</span>
                )}
              </p>
              <p className="text-xs text-ink-muted">
                {t("heads", { count: p.weight })} · {p.satispayId ? "Satispay ✓" : t("noSatispay")}
              </p>
            </div>
            {!readOnly && (
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  className="size-11 min-h-11 rounded-full p-0 text-ink-muted hover:text-ink"
                  onClick={() => open({ mode: "edit", participant: p })}
                >
                  <PencilIcon size={22} />
                  <span className="sr-only">{tc("edit")}</span>
                </Button>
                <Button
                  variant="ghost"
                  className="size-11 min-h-11 rounded-full p-0 text-ink-muted hover:bg-owes/10 hover:text-owes"
                  onClick={() => remove(p)}
                  aria-label={`${tc("remove")} ${p.name}`}
                >
                  <TrashIcon size={22} />
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {listError && (
        <p role="alert" className="text-sm font-medium text-owes">
          {listError}
        </p>
      )}
      {!readOnly && (
        <Button variant="secondary" block onClick={() => open({ mode: "add" })}>
          <PlusIcon size={22} />
          {t("addTitle")}
        </Button>
      )}

      <Sheet
        open={editing !== null}
        title={sheetTitle}
        onClose={() => setEditing(null)}
        closeLabel={tc("close")}
      >
        <form onSubmit={save} className="flex flex-col gap-4" noValidate>
          <FamilyFields
            idPrefix="family-sheet"
            value={draft}
            onChange={setDraft}
            errors={familyFieldErrors(fieldErrors, errorMessage)}
          />
          {formError && (
            <p role="alert" className="text-sm font-medium text-owes">
              {formError}
            </p>
          )}
          <Button type="submit" block disabled={pending}>
            {pending ? tc("saving") : tc("save")}
          </Button>
        </form>
      </Sheet>
    </>
  );
}
