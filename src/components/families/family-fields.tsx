"use client";

import { useTranslations } from "next-intl";
import { TextField } from "@/components/ui/text-field";
import type { LocalProfile } from "@/lib/local/storage";
import { parseSatispayLink } from "@/lib/payments/satispay";

export interface FamilyDraft {
  readonly name: string;
  readonly weight: string;
  readonly satispayLink: string;
}

/** What may be typed while entering a head count: up to two digits, one "," or "." and a decimal. */
const WEIGHT_TYPING = /^\d{0,2}(?:[.,]\d?)?$/;

export const EMPTY_FAMILY: FamilyDraft = { name: "", weight: "1", satispayLink: "" };

export function profileToDraft(profile: LocalProfile | null): FamilyDraft {
  if (!profile) return EMPTY_FAMILY;
  return {
    name: profile.name,
    weight: String(profile.weight),
    satispayLink: profile.satispayLink ?? "",
  };
}

interface FamilyFieldsProps {
  readonly value: FamilyDraft;
  readonly onChange: (next: FamilyDraft) => void;
  readonly errors?: Partial<Record<keyof FamilyDraft, string>>;
  readonly idPrefix: string;
}

/** Name, weight (step 0.5) and Satispay link with live link validation. */
export function FamilyFields({ value, onChange, errors = {}, idPrefix }: FamilyFieldsProps) {
  const t = useTranslations("family");
  const link = value.satispayLink.trim();
  const linkCheck = link ? parseSatispayLink(link) : null;
  const linkHint = linkCheck
    ? linkCheck.ok
      ? `✓ ${t("satispayValid")}`
      : t("satispayInvalid")
    : t("satispayHint");

  return (
    <div className="flex flex-col gap-4">
      <TextField
        id={`${idPrefix}-name`}
        label={t("name")}
        placeholder={t("namePlaceholder")}
        value={value.name}
        maxLength={40}
        autoComplete="family-name"
        required
        error={errors.name}
        onChange={(e) => onChange({ ...value, name: e.target.value })}
      />
      <TextField
        id={`${idPrefix}-weight`}
        label={t("weight")}
        hint={t("weightHint")}
        // Text, not type="number": number inputs reject "," in many locales (e.g. "1,5").
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={value.weight}
        error={errors.weight}
        onChange={(e) => {
          if (WEIGHT_TYPING.test(e.target.value)) onChange({ ...value, weight: e.target.value });
        }}
      />
      <TextField
        id={`${idPrefix}-satispay`}
        label={t("satispay")}
        hint={linkHint}
        type="url"
        inputMode="url"
        placeholder="https://web.satispay.com/download/qrcode/…"
        value={value.satispayLink}
        error={errors.satispayLink}
        onChange={(e) => onChange({ ...value, satispayLink: e.target.value })}
      />
    </div>
  );
}
