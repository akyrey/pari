"use client";

import { useTranslations } from "next-intl";

/** Translates an error code from a server action or validation, falling back to "unexpected". */
export function useErrorMessage(): (code: string | undefined) => string | undefined {
  const t = useTranslations("errors");
  return (code) => {
    if (!code) return undefined;
    return t.has(code) ? t(code) : t("unexpected");
  };
}
