import { expect, test } from "@playwright/test";

test("event URLs send exactly one no-referrer policy and are not indexable", async ({
  request,
}) => {
  const response = await request.get("/e/AAAAAAAAAAAAAAAAAAAAAA");
  const referrer = response
    .headersArray()
    .filter((h) => h.name.toLowerCase() === "referrer-policy");
  expect(referrer.map((h) => h.value)).toEqual(["no-referrer"]);
  expect(response.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  expect(response.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
});

test("other pages use strict-origin-when-cross-origin", async ({ request }) => {
  const response = await request.get("/");
  expect(response.headers()["referrer-policy"]).toBe("strict-origin-when-cross-origin");
});

test("the revision API is not cacheable and 404s for unknown tokens", async ({ request }) => {
  const response = await request.get("/api/e/AAAAAAAAAAAAAAAAAAAAAA/revision");
  expect(response.status()).toBe(404);
  expect(response.headers()["cache-control"]).toContain("no-store");
});

test("pages use a per-request nonce CSP and load without violations", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/Content.Security.Policy/i.test(message.text())) violations.push(message.text());
  });
  const first = await page.goto("/");
  const csp = first?.headers()["content-security-policy"] ?? "";
  const scriptSrc = csp.split(";").find((d) => d.trim().startsWith("script-src")) ?? "";
  expect(scriptSrc).toMatch(/'nonce-[A-Za-z0-9+/=]+'/);
  expect(scriptSrc).not.toContain("unsafe-inline");
  await expect(page.locator("form button[type=submit]").first()).toBeEnabled();

  const second = await page.request.get("/");
  expect(second.headers()["content-security-policy"]).not.toBe(csp);
  expect(violations).toEqual([]);
});

test("JSON APIs forbid loading anything", async ({ request }) => {
  const response = await request.get("/api/e/AAAAAAAAAAAAAAAAAAAAAA/revision");
  expect(response.headers()["content-security-policy"]).toBe(
    "default-src 'none'; frame-ancestors 'none'",
  );
});
