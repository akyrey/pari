import type { FamilyDraft } from "./family-fields";

/** Shape sent to server actions; validated server-side by familyInputSchema. */
export function toFamilyInput(draft: FamilyDraft) {
  return { name: draft.name, weight: draft.weight, satispayLink: draft.satispayLink };
}

/** Field errors from a failed action, keyed by FamilyDraft field. */
export function familyFieldErrors(
  fieldErrors: Record<string, string> | undefined,
  translate: (code: string) => string | undefined,
  prefix = "",
): Partial<Record<keyof FamilyDraft, string>> {
  const pick = (field: keyof FamilyDraft) => {
    const code = fieldErrors?.[`${prefix}${field}`];
    return code ? translate(code) : undefined;
  };
  return { name: pick("name"), weight: pick("weight"), satispayLink: pick("satispayLink") };
}
