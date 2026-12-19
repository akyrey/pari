import { describe, expect, it } from "vitest";
import { API_CSP, buildCsp, createNonce } from "./csp";

const directives = (csp: string) =>
  Object.fromEntries(
    csp.split(";").map((part) => {
      const [name, ...values] = part.trim().split(/\s+/);
      return [name, values];
    }),
  );

describe("content security policy", () => {
  it("allows only nonce'd scripts (and what they load) in production", () => {
    const csp = directives(buildCsp({ nonce: "abc", isDev: false }));
    expect(csp["script-src"]).toEqual(["'self'", "'nonce-abc'", "'strict-dynamic'"]);
    expect(csp["script-src"]).not.toContain("'unsafe-inline'");
    expect(csp["object-src"]).toEqual(["'none'"]);
    expect(csp["base-uri"]).toEqual(["'none'"]);
    expect(csp["frame-ancestors"]).toEqual(["'none'"]);
    expect(csp["frame-src"]).toEqual(["'none'"]);
    expect(csp["connect-src"]).toEqual(["'self'"]);
  });

  it("adds eval only in development and the configured third-party origins", () => {
    const csp = directives(
      buildCsp({
        nonce: "n",
        isDev: true,
        storageOrigin: "https://x.supabase.co",
        turnstile: true,
      }),
    );
    expect(csp["script-src"]).toContain("'unsafe-eval'");
    expect(csp["script-src"]).toContain("https://challenges.cloudflare.com");
    expect(csp["frame-src"]).toEqual(["https://challenges.cloudflare.com"]);
    expect(csp["img-src"]).toContain("https://x.supabase.co");
    expect(csp["connect-src"]).toEqual(["'self'", "https://x.supabase.co"]);
  });

  it("makes unpredictable base64 nonces", () => {
    const a = createNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]{22,}={0,2}$/);
    expect(createNonce()).not.toBe(a);
  });

  it("locks API responses down completely", () => {
    expect(API_CSP).toBe("default-src 'none'; frame-ancestors 'none'");
  });
});
