import { expect, test, type Page } from "@playwright/test";

async function createEvent(page: Page, eventName: string, family: string) {
  await page.goto("/");
  const form = page.getByRole("region", { name: "Nuovo evento" });
  await form.getByLabel("Nome dell'evento").fill(eventName);
  await form.getByLabel("Nome della famiglia").fill(family);
  await form.getByLabel("Persone").fill("4");
  await form
    .getByLabel("Link Satispay")
    .fill("https://web.satispay.com/download/qrcode/ROSSI-1234");
  await form.getByRole("button", { name: "Crea evento" }).click();
  await page.waitForURL(/\/e\/[A-Za-z0-9_-]{22}$/);
  return page.url();
}

test.use({ locale: "it-IT" });

test("two phones open the same link, pick families and see each other", async ({
  browser,
  page,
}) => {
  const url = await createEvent(page, "Cena da Mario", "Rossi");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cena da Mario");
  // The creator is asked who they are on first open.
  await page
    .getByRole("dialog", { name: "Chi sei?" })
    .getByRole("button", { name: "Rossi" })
    .click();
  await expect(page.getByText("Tu sei")).toBeVisible();

  const otherContext = await browser.newContext({ locale: "it-IT" });
  const other = await otherContext.newPage();
  await other.goto(url);
  const picker = other.getByRole("dialog", { name: "Chi sei?" });
  await picker.getByRole("button", { name: "Sono una nuova famiglia" }).click();
  await picker.getByLabel("Nome della famiglia").fill("Bianchi");
  await picker.getByLabel("Persone").fill("2.5");
  await picker.getByRole("button", { name: "Aggiungi" }).click();
  await expect(other.getByText("Tu sei")).toBeVisible();

  await other.getByRole("link", { name: "Famiglie" }).click();
  await expect(other.getByRole("main").getByText("Rossi", { exact: true })).toBeVisible();

  // The first phone picks up the new family through revision polling.
  await page.getByRole("link", { name: "Famiglie" }).click();
  await expect(page.getByRole("main").getByText("Bianchi", { exact: true })).toBeVisible({
    timeout: 15_000,
  });
  await otherContext.close();
});

test("rejects a duplicate family name", async ({ page }) => {
  await createEvent(page, "Gita", "Rossi");
  await page
    .getByRole("dialog", { name: "Chi sei?" })
    .getByRole("button", { name: "Rossi" })
    .click();
  await page.getByRole("link", { name: "Famiglie" }).click();
  await page.getByRole("button", { name: "Aggiungi famiglia" }).click();
  const sheet = page.getByRole("dialog", { name: "Aggiungi famiglia" });
  await sheet.getByLabel("Nome della famiglia").fill("rossi");
  await sheet.getByRole("button", { name: "Salva" }).click();
  await expect(sheet.getByText("Esiste già una famiglia con questo nome")).toBeVisible();
});

test("unknown tokens show a friendly not-found page", async ({ page }) => {
  await page.goto("/e/AAAAAAAAAAAAAAAAAAAAAA");
  await expect(page.getByRole("heading", { name: "Evento non trovato" })).toBeVisible();
});
