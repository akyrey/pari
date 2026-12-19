const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";

interface CspOptions {
  readonly nonce: string;
  readonly isDev: boolean;
  /** Supabase Storage origin when attachments are served from there. */
  readonly storageOrigin?: string;
  /** Cloudflare Turnstile on the create form. */
  readonly turnstile?: boolean;
}

const join = (...values: (string | false | undefined)[]) =>
  values.filter((value): value is string => Boolean(value)).join(" ");

/**
 * Per-request page policy (SPEC §8.1): scripts need the request nonce; 'strict-dynamic'
 * extends trust to scripts those load (Next.js chunks, Turnstile).
 */
export function buildCsp({ nonce, isDev, storageOrigin, turnstile }: CspOptions): string {
  return [
    "default-src 'self'",
    `script-src ${join("'self'", `'nonce-${nonce}'`, "'strict-dynamic'", isDev && "'unsafe-eval'", turnstile && TURNSTILE_ORIGIN)}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${join("'self'", "data:", "blob:", storageOrigin)}`,
    "font-src 'self'",
    `connect-src ${join("'self'", storageOrigin)}`,
    `frame-src ${turnstile ? TURNSTILE_ORIGIN : "'none'"}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");
}

/** JSON and file responses never need to load anything. */
export const API_CSP = "default-src 'none'; frame-ancestors 'none'";

export function createNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...bytes));
}

export function storageOriginFrom(driver?: string, supabaseUrl?: string): string | undefined {
  if (driver !== "supabase" || !supabaseUrl) return undefined;
  try {
    return new URL(supabaseUrl).origin;
  } catch {
    return undefined;
  }
}
