import { createHmac, timingSafeEqual } from "node:crypto";

type Params = Readonly<Record<string, string>>;

const canonical = (params: Params) =>
  Object.keys(params)
    .filter((key) => key !== "sig")
    .sort()
    .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(params[key] ?? "")}`)
    .join("&");

const hmac = (secret: string, payload: string) =>
  createHmac("sha256", secret).update(payload).digest("base64url");

/** Adds `exp` (unix seconds) and an HMAC `sig` over every parameter. */
export function signParams(
  params: Params,
  ttlSeconds: number,
  secret: string,
  now = Date.now(),
): Record<string, string> {
  const withExpiry = { ...params, exp: String(Math.floor(now / 1000) + ttlSeconds) };
  return { ...withExpiry, sig: hmac(secret, canonical(withExpiry)) };
}

/** Returns the original parameters (without exp/sig) when the signature is valid and fresh. */
export function verifyParams(
  params: Params,
  secret: string,
  now = Date.now(),
): Record<string, string> | null {
  const { sig, exp, ...rest } = params;
  if (!sig || !exp || !/^\d+$/.test(exp)) return null;
  if (Number(exp) * 1000 < now) return null;
  const expected = Buffer.from(hmac(secret, canonical({ ...rest, exp })));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return rest;
}
