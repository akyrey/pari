export const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
/** Cloudflare documents tokens of up to 2048 characters. */
const MAX_TOKEN_LENGTH = 2048;
const TIMEOUT_MS = 5000;

/** Server-side Turnstile check (SPEC §8.1). Any error counts as a failed check. */
export async function verifyTurnstile(
  token: string,
  remoteIp: string,
  secret: string,
  doFetch: typeof fetch = fetch,
): Promise<boolean> {
  if (!token || token.length > MAX_TOKEN_LENGTH) return false;
  try {
    const response = await doFetch(SITEVERIFY_URL, {
      method: "POST",
      body: new URLSearchParams({ secret, response: token, remoteip: remoteIp }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!response.ok) return false;
    const body: unknown = await response.json();
    return typeof body === "object" && body !== null && "success" in body && body.success === true;
  } catch {
    return false;
  }
}
