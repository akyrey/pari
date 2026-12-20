/**
 * Captures documentation screenshots: SCREENSHOTS=1 pnpm test:e2e --project=mobile e2e/screenshots.spec.ts
 * Each phase extends this flow; images land in docs/screenshots/.
 */
import { expect, test, type Page } from "@playwright/test";
import { createEvent, joinAs } from "./helpers";

test.skip(!process.env.SCREENSHOTS, "screenshots are captured on demand");
test.use({ locale: "it-IT" });

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `docs/screenshots/${name}.png`, animations: "disabled" });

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

test("phase 3: expenses", async ({ page, browser }) => {
  const url = await createEvent(page, "Cena da Mario", "Rossi");
  const other = await joinAs(browser, url, "Bianchi", "2.5");
  await other.context().close();
  await page.reload();

  await page.getByRole("link", { name: "Nuova spesa" }).click();
  await page.getByLabel("Descrizione").fill("Pizzeria Da Mario");
  await page.getByRole("radio", { name: "Scontrino" }).click();
  const lines = page.getByRole("listitem").filter({ has: page.getByPlaceholder("Margherita") });
  await lines.nth(0).getByPlaceholder("Margherita").fill("Margherita");
  await lines.nth(0).getByLabel("Q.tà").fill("3");
  await lines.nth(0).getByLabel("Prezzo").fill("8");
  await page.getByRole("button", { name: "Aggiungi voce" }).click();
  await lines.nth(1).getByPlaceholder("Margherita").fill("Diavola");
  await lines.nth(1).getByLabel("Prezzo").fill("9,50");
  await lines.nth(1).getByRole("button", { name: "Bianchi", exact: true }).click();
  await page.getByRole("button", { name: "Coperto" }).click();
  await page.getByLabel("Importo").fill("6");
  await shot(page, "phase3-editor-itemized");
  await page.getByRole("button", { name: "Salva spesa" }).click();
  await page.waitForURL(url);

  await page.getByRole("link", { name: "Nuova spesa" }).click();
  await page.getByLabel("Descrizione").fill("Benzina");
  await page.getByLabel("Totale", { exact: true }).fill("60");
  await shot(page, "phase3-editor-equal");
  await page.getByRole("button", { name: "Salva spesa" }).click();
  await page.waitForURL(url);
  await expect(page.getByRole("link", { name: /Benzina/ })).toBeVisible();
  await shot(page, "phase3-expense-list");
});

test("phase 4: settlement", async ({ page, browser }) => {
  const url = await createEvent(page, "Weekend al lago", "Rossi");
  const bianchi = await joinAs(browser, url, "Bianchi", "2");
  const verdi = await joinAs(browser, url, "Verdi", "3");
  await page.reload();
  for (const [title, total] of [
    ["Casa al lago", "420"],
    ["Spesa", "96,40"],
  ] as const) {
    await page.getByRole("link", { name: "Nuova spesa" }).click();
    await page.getByLabel("Descrizione").fill(title);
    await page.getByLabel("Totale", { exact: true }).fill(total);
    await page.getByRole("radio", { name: "A testa" }).click();
    await page.getByRole("button", { name: "Salva spesa" }).click();
    await page.waitForURL(url);
  }
  await verdi.context().close();

  await bianchi.goto(`${url}/balances`);
  await expect(bianchi.getByRole("link", { name: /con Satispay/ }).first()).toBeVisible();
  await shot(bianchi, "phase4-saldi-phone");
  await bianchi.getByText("Dettaglio per famiglia").scrollIntoViewIfNeeded();
  await shot(bianchi, "phase4-breakdown");

  const desktop = await (
    await browser.newContext({
      locale: "it-IT",
      viewport: { width: 1280, height: 900 },
      deviceScaleFactor: 1,
      isMobile: false,
      hasTouch: false,
    })
  ).newPage();
  await desktop.goto(`${url}/balances`);
  await desktop
    .getByRole("dialog", { name: "Chi sei?" })
    .getByRole("button", { name: "Verdi" })
    .click();
  await expect(desktop.getByRole("img", { name: /Codice QR/ }).first()).toBeVisible();
  await shot(desktop, "phase4-saldi-desktop-qr");
  await desktop.context().close();

  for (const box of await bianchi.getByRole("checkbox", { name: /Segna come pagato/ }).all()) {
    if (await box.isVisible()) {
      await box.check();
      break;
    }
  }
  await expect(bianchi.getByText("Pagamenti registrati")).toBeVisible();
  await shot(bianchi, "phase4-after-pagato");
  await bianchi.context().close();
});

/** A receipt-like photo drawn in the browser (no binary fixtures in the repo). */
async function receiptPhoto(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 1800;
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#8a6e52";
    c.fillRect(0, 0, 1200, 1800);
    c.fillStyle = "#fbfaf5";
    c.fillRect(220, 120, 760, 1560);
    c.fillStyle = "#222";
    c.font = "bold 64px monospace";
    c.fillText("PIZZERIA DA MARIO", 270, 260);
    c.font = "44px monospace";
    const rows = [
      ["2 Margherita", "16,00"],
      ["1 Diavola", "9,50"],
      ["3 Birra media", "15,00"],
      ["Coperto x4", "8,00"],
      ["Acqua", "3,00"],
    ];
    rows.forEach(([label, price], i) => {
      c.fillText(label!, 270, 420 + i * 90);
      c.fillText(price!, 780, 420 + i * 90);
    });
    c.font = "bold 56px monospace";
    c.fillText("TOTALE", 270, 960);
    c.fillText("51,50", 750, 960);
    return canvas.toDataURL("image/jpeg", 0.9).split(",")[1]!;
  });
  return Buffer.from(base64, "base64");
}

test("phase 5: receipt attachments", async ({ page }) => {
  const url = await createEvent(page, "Pizzata", "Rossi");
  await page.getByRole("link", { name: "Nuova spesa" }).click();
  await page.getByLabel("Descrizione").fill("Da Mario");
  await page.getByLabel("Totale", { exact: true }).fill("51,50");
  await page.getByTestId("attachment-input").setInputFiles({
    name: "scontrino.jpg",
    mimeType: "image/jpeg",
    buffer: await receiptPhoto(page),
  });
  await expect(page.getByText("Verrà caricata quando salvi").first()).toBeVisible();
  await page.getByRole("heading", { name: "Ricevute" }).scrollIntoViewIfNeeded();
  await shot(page, "phase5-editor-queued");

  await page.getByRole("button", { name: "Salva spesa" }).click();
  await page.waitForURL(url);
  await page.getByRole("link", { name: /Da Mario/ }).click();
  await page.getByTestId("attachment-input").setInputFiles({
    name: "fattura.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n%%EOF\n", "latin1"),
  });
  await expect(page.getByRole("link", { name: /Apri PDF 2/ })).toBeVisible();
  await page.getByRole("heading", { name: "Ricevute" }).scrollIntoViewIfNeeded();
  await shot(page, "phase5-editor-receipts");

  await page.getByRole("button", { name: "Apri ricevuta 1" }).click();
  const viewer = page.getByRole("dialog", { name: "Ricevuta 1 di 2" });
  await viewer.getByRole("img").evaluate((img: HTMLImageElement) => img.decode());
  await shot(page, "phase5-viewer");
  await viewer.getByRole("button", { name: "Chiudi" }).click();

  await page.goto(url);
  await expect(page.getByRole("link", { name: /Da Mario/ })).toContainText("2 ricevute");
  await shot(page, "phase5-expense-list");
});

test("phase 6: language, privacy, lifecycle, offline", async ({ page, context }) => {
  await page.goto("/");
  await shot(page, "phase6-home-language");
  await page.getByRole("button", { name: /EN/ }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await shot(page, "phase6-home-english");
  await page.getByRole("button", { name: /IT/ }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "it");

  await page.goto("/privacy");
  await shot(page, "phase6-privacy");

  const url = await createEvent(page, "Weekend al lago", "Rossi");
  await page.goto(`${url}/settings`);
  await page.getByRole("button", { name: "Archivia evento" }).scrollIntoViewIfNeeded();
  await shot(page, "phase6-settings-lifecycle");
  await page.getByRole("button", { name: "Archivia evento" }).click();
  await expect(page.getByText("Questo evento è archiviato")).toBeVisible();
  await shot(page, "phase6-archived");

  await page.waitForFunction(() => navigator.serviceWorker?.controller !== null);
  await context.setOffline(true);
  await page.goto("/privacy");
  await shot(page, "phase6-offline");
  await context.setOffline(false);
});

test("record a payment outside the plan", async ({ page, browser }) => {
  const url = await createEvent(page, "Weekend", "Rossi");
  const other = await joinAs(browser, url, "Bianchi");
  await other.context().close();
  await page.reload();
  await page.getByRole("link", { name: "Nuova spesa" }).click();
  await page.getByLabel("Descrizione").fill("Spesa");
  await page.getByLabel("Totale", { exact: true }).fill("60");
  await page.getByRole("button", { name: "Salva spesa" }).click();
  await page.waitForURL(url);
  await page.goto(`${url}/balances`);
  await page.getByRole("button", { name: "Registra un pagamento" }).click();
  await page.getByLabel("Chi ha pagato").selectOption({ label: "Bianchi" });
  await page.getByLabel("Importo").fill("20");
  await page.getByRole("heading", { name: "Registra un pagamento" }).scrollIntoViewIfNeeded();
  await shot(page, "manual-payment-form");
  await page.getByRole("button", { name: "Registra pagamento" }).click();
  await expect(page.getByRole("region", { name: "Pagamenti registrati" })).toBeVisible();
  await page.getByRole("heading", { name: "Saldi" }).scrollIntoViewIfNeeded();
  await shot(page, "manual-payment-recorded");
});
