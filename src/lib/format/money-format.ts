import type { Locale } from "@/i18n/locale";
import { assertCents, MAX_CENTS, type Cents } from "@/lib/money/cents";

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

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parses a calendar date "YYYY-MM-DD" as UTC midnight; throws RangeError if impossible. */
/** Bare amount without currency or grouping ("42,50" / "42.50"), for pasting into apps. */
export function formatPlainAmount(cents: Cents, locale: Locale): string {
  assertCents(cents);
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const separator = locale === "it" ? "," : ".";
  return `${sign}${Math.floor(abs / 100)}${separator}${String(abs % 100).padStart(2, "0")}`;
}

export function parseIsoDate(isoDate: string): Date {
  const match = ISO_DATE.exec(isoDate);
  const date = match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
    : null;
  if (!date || date.toISOString().slice(0, 10) !== isoDate)
    throw new RangeError(`invalid date: ${isoDate}`);
  return date;
}

/** "2026-12-14" → "14/12" (dates are calendar dates, no time zone involved). */
export function formatShortDate(isoDate: string, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  }).format(parseIsoDate(isoDate));
}

/** "2026-12-14" → "14 dicembre 2026" / "14 December 2026". */
export function formatLongDate(isoDate: string, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(parseIsoDate(isoDate));
}

const escape = (separator: string) => (separator === "." ? "\\." : separator);

function integerPart(raw: string, thousands: "." | ","): string | null {
  if (!raw.includes(thousands)) return /^\d+$/.test(raw) ? raw : null;
  const grouped = new RegExp(`^[1-9]\\d{0,2}(?:${escape(thousands)}\\d{3})+$`);
  return grouped.test(raw) ? raw.split(thousands).join("") : null;
}

function parseUnsigned(text: string): Cents | null {
  const last = Math.max(text.lastIndexOf(","), text.lastIndexOf("."));
  if (last === -1) return Number(text) * 100;
  const separator = text[last] as "." | ",";
  const other = separator === "," ? "." : ",";
  const decimals = text.slice(last + 1);

  if (decimals.length >= 1 && decimals.length <= 2) {
    const whole = integerPart(text.slice(0, last), other);
    return whole === null || whole === ""
      ? null
      : Number(whole) * 100 + Number(decimals.padEnd(2, "0"));
  }
  // "1.234.567": the same separator repeated can only be grouping. "1,234" stays ambiguous.
  const repeated = text.split(separator).length > 2 && !text.includes(other);
  if (decimals.length === 3 && repeated) {
    const whole = integerPart(text, separator);
    return whole === null ? null : Number(whole) * 100;
  }
  return null;
}

export interface ParseEuroOptions {
  /** Accept a leading minus (discounts). */
  readonly allowNegative?: boolean;
}

/**
 * Parses a euro amount typed by a person ("42,5", "1.234,56", "€ 3,20") into cents.
 * Ambiguous ("1,234") or out-of-range input returns null.
 */
export function parseEuroInput(
  input: string,
  { allowNegative = false }: ParseEuroOptions = {},
): Cents | null {
  let text = input.trim().replace(/^€\s*/, "").replace(/\s*€$/, "");
  let sign = 1;
  if (/^[-−]/.test(text)) {
    if (!allowNegative) return null;
    sign = -1;
    text = text.slice(1).trim();
  }
  if (!/^[\d.,]+$/.test(text)) return null;
  const cents = parseUnsigned(text);
  if (cents === null || cents > MAX_CENTS) return null;
  return cents === 0 ? 0 : sign * cents;
}
