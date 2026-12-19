import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const isDev = process.env.NODE_ENV !== "production";

/** Attachments are uploaded to and viewed from Supabase Storage directly (SPEC §5.6). */
function storageOrigin(): string {
  if (process.env.STORAGE_DRIVER !== "supabase" || !process.env.SUPABASE_URL) return "";
  try {
    return ` ${new URL(process.env.SUPABASE_URL).origin}`;
  } catch {
    return "";
  }
}
const STORAGE_ORIGIN = storageOrigin();

// Phase 2 baseline CSP; nonce-based script-src hardening is tracked for Phase 6 (DECISIONS D9).
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob:${STORAGE_ORIGIN}`,
  "font-src 'self'",
  `connect-src 'self'${STORAGE_ORIGIN}`,
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: ["@electric-sql/pglite"],
  async headers() {
    const common = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Permissions-Policy", value: "camera=(self), geolocation=(), microphone=()" },
      { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
    ];
    // Event URLs carry a bearer token: never leak it via Referer, never index it.
    const secret = [
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
      { key: "Cache-Control", value: "private, no-store" },
    ];
    return [
      { source: "/:path*", headers: common },
      // Everything except event URLs; those get no-referrer only (no conflicting duplicates).
      {
        source: "/((?!e/|api/e/).*)",
        headers: [{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }],
      },
      { source: "/e/:token*", headers: secret },
      { source: "/api/e/:token*", headers: secret },
    ];
  },
};

export default withNextIntl(nextConfig);
