"use client";

import { useTranslations } from "next-intl";
import type { MouseEvent } from "react";
import { useEvent } from "./event-context";

/** onClick for in-app links: asks before discarding an editor's unsaved changes. */
export function useLeaveGuard(): (event: MouseEvent<HTMLAnchorElement>) => void {
  const t = useTranslations("expenses");
  const { hasUnsavedChanges } = useEvent();
  return (event) => {
    if (hasUnsavedChanges && !window.confirm(t("discardChanges"))) event.preventDefault();
  };
}
