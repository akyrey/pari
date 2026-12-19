import { expect, type Browser, type Page } from "@playwright/test";

export async function createEvent(page: Page, eventName: string, family: string, weight = "4") {
  await page.goto("/");
  const form = page.getByRole("region", { name: "Nuovo evento" });
  await form.getByLabel("Nome dell'evento").fill(eventName);
  await form.getByLabel("Nome della famiglia").fill(family);
  await form.getByLabel("Persone").fill(weight);
  await form
    .getByLabel("Link Satispay")
    .fill("https://web.satispay.com/download/qrcode/S6Y-CON--ROSSI1");
  await form.getByRole("button", { name: "Crea evento" }).click();
  await page.waitForURL(/\/e\/[A-Za-z0-9_-]{22}$/);
  await page
    .getByRole("dialog", { name: "Chi sei?" })
    .getByRole("button", { name: family })
    .click();
  await expect(page.getByText("Tu sei")).toBeVisible();
  return page.url();
}

/** Opens the event in a fresh browser context and registers a new family. */
export async function joinAs(browser: Browser, url: string, family: string, weight = "2") {
  const context = await browser.newContext({ locale: "it-IT" });
  const page = await context.newPage();
  await page.goto(url);
  const picker = page.getByRole("dialog", { name: "Chi sei?" });
  await picker.getByRole("button", { name: "Sono una nuova famiglia" }).click();
  await picker.getByLabel("Nome della famiglia").fill(family);
  await picker.getByLabel("Persone").fill(weight);
  await picker.getByRole("button", { name: "Aggiungi" }).click();
  await expect(page.getByText("Tu sei")).toBeVisible();
  return page;
}
