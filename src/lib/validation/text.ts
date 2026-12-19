import { z } from "zod";

// C0/C1 controls and bidirectional overrides/isolates/marks (spoofing in names and logs).
const UNSAFE_CHARACTERS = /[\u0000-\u001F\u007F-\u009F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

export function cleanText(value: string): string {
  return value.replace(UNSAFE_CHARACTERS, "").trim();
}

// Raw input may carry strippable characters, but never more than this multiple of the limit.
const RAW_LENGTH_FACTOR = 4;

/** A user-visible label: cleaned, required, bounded (raw length is bounded before cleaning). */
export function labelSchema(maxLength: number) {
  return z
    .string()
    .max(maxLength * RAW_LENGTH_FACTOR, "too_long")
    .transform(cleanText)
    .pipe(z.string().min(1, "required").max(maxLength, "too_long"));
}
