"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  FamilyFields,
  profileToDraft,
  type FamilyDraft,
} from "@/components/families/family-fields";
import { Button } from "@/components/ui/button";
import { useIsClient } from "@/components/ui/use-is-client";
import { getProfile, setProfile } from "@/lib/local/storage";
import { parseSatispayLink } from "@/lib/payments/satispay";

export function ProfileCard() {
  return useIsClient() ? <ProfileCardInner /> : null;
}

function ProfileCardInner() {
  const t = useTranslations("home");
  const tc = useTranslations("common");
  const [draft, setDraft] = useState<FamilyDraft>(() => profileToDraft(getProfile()));
  const [saved, setSaved] = useState(false);

  const weight = Number(draft.weight.replace(",", "."));
  const link = draft.satispayLink.trim();
  const valid =
    draft.name.trim().length > 0 &&
    weight > 0 &&
    weight <= 20 &&
    (!link || parseSatispayLink(link).ok);

  return (
    <details className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
      <summary className="cursor-pointer font-semibold">{t("profileTitle")}</summary>
      <form
        className="mt-4 flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          setProfile({ name: draft.name.trim(), weight, satispayLink: link || undefined });
          setSaved(true);
        }}
      >
        <p className="text-sm text-ink-muted">{t("profileHint")}</p>
        <FamilyFields
          idPrefix="profile"
          value={draft}
          onChange={(next) => (setDraft(next), setSaved(false))}
        />
        <Button type="submit" variant="secondary" disabled={!valid}>
          {tc("save")}
        </Button>
        {saved && (
          <p role="status" className="text-sm text-owed">
            {t("profileSaved")}
          </p>
        )}
      </form>
    </details>
  );
}
