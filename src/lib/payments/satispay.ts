/**
 * Satispay link parsing and building. The link format is undocumented (SPEC §5.5), so all
 * knowledge of it lives in this one module.
 */
import type { Cents } from "@/lib/money/cents";
import type { ParseResult, PaymentMethod } from "./types";

export type SatispayParseError =
  "invalid_url" | "unsupported_host" | "unsupported_path" | "invalid_id";

const ID_PATTERN = /^[A-Za-z0-9-]{4,64}$/;
const MATCH_HOST = "www.satispay.com";
const QR_HOST = "web.satispay.com";
const PATH_PREFIX_BY_HOST: Readonly<Record<string, string>> = {
  [QR_HOST]: "/download/qrcode/",
  [MATCH_HOST]: "/app/match/link/user/",
};

export function isSatispayId(value: string): boolean {
  return ID_PATTERN.test(value);
}

export function parseSatispayLink(input: string): ParseResult<SatispayParseError> {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return { ok: false, error: "invalid_url" };
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    return { ok: false, error: "invalid_url" };
  }
  const prefix = PATH_PREFIX_BY_HOST[url.hostname];
  if (!prefix) return { ok: false, error: "unsupported_host" };
  if (!url.pathname.startsWith(prefix)) return { ok: false, error: "unsupported_path" };

  const id = url.pathname.slice(prefix.length).replace(/\/$/, "");
  return isSatispayId(id) ? { ok: true, value: id } : { ok: false, error: "invalid_id" };
}

export function buildSatispayLink(id: string, amountCents: Cents): string {
  if (!isSatispayId(id)) throw new Error("invalid Satispay id");
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw new Error("invalid amount");
  return `https://${MATCH_HOST}${PATH_PREFIX_BY_HOST[MATCH_HOST]}${id}?amount=${amountCents}&currency=EUR`;
}

export const satispay: PaymentMethod<SatispayParseError> = {
  kind: "satispay",
  label: "Satispay",
  parse: parseSatispayLink,
  buildLink: buildSatispayLink,
};
