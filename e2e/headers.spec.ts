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
