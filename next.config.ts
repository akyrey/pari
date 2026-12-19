import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { API_CSP } from "./src/lib/csp";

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
    ];
    // Event URLs carry a bearer token: never leak it via Referer, never index it.
    const secret = [
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
      { key: "Cache-Control", value: "private, no-store" },
    ];
    return [
      { source: "/:path*", headers: common },
      // Always revalidate the service worker so updates roll out on the next visit.
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
      // Pages get a per-request nonce policy from src/proxy.ts. JSON APIs load nothing; signed
      // files are left without one so browsers' PDF viewers keep working (nosniff applies).
      {
        source: "/api/((?!files).*)",
        headers: [{ key: "Content-Security-Policy", value: API_CSP }],
      },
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
