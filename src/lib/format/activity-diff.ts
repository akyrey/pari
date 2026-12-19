import type { Locale } from "@/i18n/locale";
import { formatCents } from "./money-format";

/** Human-readable value of one field in an activity-log diff. */
export function formatDiffValue(field: string, value: unknown, locale: Locale): string {
  if (value === null || value === undefined || value === "") return "—";
  if (field.endsWith("Cents") && typeof value === "number") return formatCents(value, locale);
  if (Array.isArray(value)) return value.map(String).join(", ");
  return String(value);
}
