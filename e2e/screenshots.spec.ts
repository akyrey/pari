/**
 * Captures documentation screenshots: SCREENSHOTS=1 pnpm test:e2e --project=mobile e2e/screenshots.spec.ts
 * Each phase extends this flow; images land in docs/screenshots/.
 */
import { expect, test, type Page } from "@playwright/test";

test.skip(!process.env.SCREENSHOTS, "screenshots are captured on demand");
test.use({ locale: "it-IT" });

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `docs/screenshots/${name}.png` });

test("phase 2: events and families", async ({ page, browser }) => {
  await page.goto("/");
  const form = page.getByRole("region", { name: "Nuovo evento" });
  await form.getByLabel("Nome dell'evento").fill("Cena da Mario");
  await form.getByLabel("Nome della famiglia").fill("Rossi");
  await form.getByLabel("Persone").fill("4");
  await form
    .getByLabel("Link Satispay")
    .fill("https://web.satispay.com/download/qrcode/S6Y-CON--ROSSI1");
  await shot(page, "phase2-home-create");
  await form.getByRole("button", { name: "Crea evento" }).click();
  await page.waitForURL(/\/e\//);
  const url = page.url();

  await expect(page.getByRole("dialog", { name: "Chi sei?" })).toBeVisible();
  await shot(page, "phase2-who-are-you");
  await page
    .getByRole("dialog", { name: "Chi sei?" })
    .getByRole("button", { name: "Rossi" })
    .click();

  const other = await (await browser.newContext({ locale: "it-IT" })).newPage();
  for (const [name, weight] of [
    ["Bianchi", "2.5"],
    ["Verdi", "2"],
  ] as const) {
    await other.goto(url);
    await other.evaluate(() => localStorage.clear());
    await other.reload();
    const picker = other.getByRole("dialog", { name: "Chi sei?" });
    await picker.getByRole("button", { name: "Sono una nuova famiglia" }).click();
    await picker.getByLabel("Nome della famiglia").fill(name);
    await picker.getByLabel("Persone").fill(weight);
    await picker.getByRole("button", { name: "Aggiungi" }).click();
    await expect(other.getByText("Tu sei")).toBeVisible();
  }

  await page.getByRole("link", { name: "Famiglie" }).click();
  await expect(page.getByRole("main").getByText("Verdi", { exact: true })).toBeVisible({
    timeout: 15_000,
  });
  await shot(page, "phase2-families");
  await page.getByRole("link", { name: "Attività" }).click();
  await expect(page.getByRole("main").getByText("ha creato").first()).toBeVisible();
  await shot(page, "phase2-activity");
  await page.goto("/");
  await shot(page, "phase2-home-my-events");
});
