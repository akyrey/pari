import { expect, test } from "@playwright/test";

test("serves an installable web app manifest with its icons", async ({ page, request }) => {
  await page.goto("/");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(href).toBeTruthy();
  const response = await request.get(href!);
  expect(response.ok()).toBe(true);
  const manifest = await response.json();
  expect(manifest).toMatchObject({ name: "Pari", start_url: "/", display: "standalone" });
  const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes);
  expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  expect(manifest.icons.some((icon: { purpose?: string }) => icon.purpose === "maskable")).toBe(
    true,
  );
  for (const icon of manifest.icons as { src: string }[]) {
    expect((await request.get(icon.src)).ok()).toBe(true);
  }
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
});

test("offline navigations show the offline page; event pages are never cached", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload(); // now controlled by the worker
  await context.setOffline(true);
  await page.goto("/e/AAAAAAAAAAAAAAAAAAAAAA").catch(() => undefined);
  await expect(page.getByRole("heading", { name: /offline/i })).toBeVisible();
  const cached = await page.evaluate(async () => {
    const keys = await caches.keys();
    const urls = await Promise.all(
      keys.map(async (key) => (await (await caches.open(key)).keys()).map((r) => r.url)),
    );
    return urls.flat();
  });
  expect(cached.some((url) => url.includes("/e/"))).toBe(false);
  expect(cached.some((url) => url.includes("/api/"))).toBe(false);
  await context.setOffline(false);
});
