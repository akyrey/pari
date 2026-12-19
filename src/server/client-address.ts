/**
 * The client IP as seen by the hosting proxy. On Vercel `x-forwarded-for` is set by the
 * platform (client-supplied values are overwritten), so its first entry is trustworthy.
 */
export function clientAddress(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  return headers.get("x-real-ip")?.trim() || "unknown";
}
