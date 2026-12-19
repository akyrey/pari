import { NextResponse, type NextRequest } from "next/server";
import { buildCsp, createNonce, storageOriginFrom } from "@/lib/csp";

/**
 * Sets a per-request nonce CSP on pages (DECISIONS D9). Next.js reads the nonce from the
 * request's Content-Security-Policy header and adds it to its own scripts.
 */
export function proxy(request: NextRequest) {
  const nonce = createNonce();
  const csp = buildCsp({
    nonce,
    isDev: process.env.NODE_ENV !== "production",
    storageOrigin: storageOriginFrom(process.env.STORAGE_DRIVER, process.env.SUPABASE_URL),
    turnstile: Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY),
  });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      // Pages only: API routes and static assets get their headers from next.config.ts.
      source: "/((?!api/|_next/static|_next/image|icons/|sw.js|manifest.webmanifest).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
