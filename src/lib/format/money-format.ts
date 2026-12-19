import type { Locale } from "@/i18n/locale";
import type { Cents } from "@/lib/money/cents";

const INTL_LOCALE: Record<Locale, string> = { it: "it-IT", en: "en-GB" };

const currencyFormatters = new Map<Locale, Intl.NumberFormat>();

export function formatCents(cents: Cents, locale: Locale): string {
  let formatter = currencyFormatters.get(locale);
  if (!formatter) {
    formatter = new Intl.NumberFormat(INTL_LOCALE[locale], { style: "currency", currency: "EUR" });
    currencyFormatters.set(locale, formatter);
  }
  return formatter.format(cents / 100);
}

/** "2026-12-14" → "14/12" (dates are calendar dates, no time zone involved). */
export function formatShortDate(isoDate: string, locale: Locale): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year!, month! - 1, day!)));
}

/** "2026-12-14" → "14 dicembre 2026" / "14 December 2026". */
export function formatLongDate(isoDate: string, locale: Locale): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year!, month! - 1, day!)));
}

const GROUPED = /^\d{1,3}(?:[.,]\d{3})+$/;

function integerPart(raw: string, thousands: "." | ","): string | null {
  if (!raw.includes(thousands)) return /^\d+$/.test(raw) ? raw : null;
  return GROUPED.test(raw) && !raw.includes(thousands === "." ? "," : ".")
    ? raw.split(thousands).join("")
    : null;
}

/**
 * Parses a euro amount typed by a person ("42,5", "1.234,56", "€ 3,20") into cents.
 * Ambiguous input such as "1,234" (thousands or decimals?) is rejected. Returns null if invalid.
 */
export function parseEuroInput(input: string): Cents | null {
  const text = input.replace(/[€\s\u00a0]/g, "");
  if (!/^[\d.,]+$/.test(text)) return null;

  const lastSeparator = Math.max(text.lastIndexOf(","), text.lastIndexOf("."));
  const decimals = lastSeparator === -1 ? "" : text.slice(lastSeparator + 1);
  const hasDecimal = lastSeparator !== -1 && decimals.length >= 1 && decimals.length <= 2;

  let whole: string | null;
  let fraction = "";
  if (hasDecimal) {
    const separator = text[lastSeparator] as "." | ",";
    whole = integerPart(text.slice(0, lastSeparator), separator === "," ? "." : ",");
    fraction = decimals;
  } else if (lastSeparator === -1) {
    whole = text;
  } else {
    return null; // e.g. "1,234": ambiguous
  }
  if (whole === null || whole === "") return null;
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}
