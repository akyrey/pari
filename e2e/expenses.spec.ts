import { expect, test } from "@playwright/test";
import { createEvent, joinAs } from "./helpers";

test.use({ locale: "it-IT" });

test("itemized dinner entered on one phone is visible on the other", async ({ page, browser }) => {
  const url = await createEvent(page, "Pizzeria", "Rossi");
  const other = await joinAs(browser, url, "Bianchi");
  await page.reload();

  await page.getByRole("link", { name: "Nuova spesa" }).click();
  await page.getByLabel("Descrizione").fill("Da Mario");
  await page.getByRole("radio", { name: "Scontrino" }).click();

  const lines = page.getByRole("listitem").filter({ has: page.getByPlaceholder("Margherita") });
  await lines.nth(0).getByPlaceholder("Margherita").fill("Margherita");
  await lines.nth(0).getByLabel("Q.tà").fill("2");
  await lines.nth(0).getByLabel("Prezzo").fill("8");

  await page.getByRole("button", { name: "Aggiungi voce" }).click();
  await lines.nth(1).getByPlaceholder("Margherita").fill("Diavola");
  await lines.nth(1).getByLabel("Prezzo").fill("9,50");
  await lines.nth(1).getByRole("button", { name: "Rossi", exact: true }).click();
  await lines.nth(1).getByRole("button", { name: "Bianchi", exact: true }).click();

  await page.getByRole("button", { name: "Coperto" }).click();
  await page.getByLabel("Importo").fill("4");

  await expect(page.getByText("Totale scontrino")).toBeVisible();
  const preview = page
    .getByRole("region", { name: "Quote" })
    .or(page.locator("section", { has: page.getByRole("heading", { name: "Quote" }) }));
  await expect(preview.getByText("Rossi")).toBeVisible();
  await page.getByRole("button", { name: "Salva spesa" }).click();

  await page.waitForURL(url);
  await expect(page.getByRole("link", { name: /Da Mario/ })).toContainText("29,50");

  // The other phone sees it through polling, with its own share highlighted.
  await expect(other.getByRole("link", { name: /Da Mario/ })).toBeVisible({ timeout: 15_000 });
  await expect(other.getByRole("link", { name: /Da Mario/ })).toContainText("tu:");
  await other.context().close();
});

test("equal expense: edit, delete with undo", async ({ page, browser }) => {
  const url = await createEvent(page, "Gita", "Rossi");
  const other = await joinAs(browser, url, "Verdi");
  await other.context().close();
  await page.reload();

  await page.getByRole("link", { name: "Nuova spesa" }).click();
  await page.getByLabel("Descrizione").fill("Benzina");
  await page.getByLabel("Totale", { exact: true }).fill("60");
  await page.getByRole("radio", { name: "A testa" }).click();
  await expect(page.getByText("40,00")).toBeVisible();
  await page.getByRole("button", { name: "Salva spesa" }).click();
  await page.waitForURL(url);

  await page.getByRole("link", { name: /Benzina/ }).click();
  await page.getByLabel("Totale", { exact: true }).fill("90");
  await page.getByRole("button", { name: "Salva spesa" }).click();
  await page.waitForURL(url);
  await expect(page.getByRole("link", { name: /Benzina/ })).toContainText("90,00");

  await page.getByRole("link", { name: /Benzina/ }).click();
  await page.getByRole("button", { name: "Elimina spesa" }).click();
  await expect(page.getByText("Spesa «Benzina» eliminata")).toBeVisible();
  await expect(page.getByRole("link", { name: /Benzina/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Annulla" }).click();
  await expect(page.getByRole("link", { name: /Benzina/ })).toBeVisible();
});

test("shows validation errors instead of saving", async ({ page }) => {
  await createEvent(page, "Errori", "Rossi");
  await page.getByRole("link", { name: "Nuova spesa" }).click();
  await page.getByRole("button", { name: "Salva spesa" }).click();
  await expect(page.getByText("Importo non valido")).toBeVisible();
  await expect(page.getByText("Campo obbligatorio")).toBeVisible();
});

test("receipt rows: focus follows added rows and discounts can be made negative", async ({
  page,
}) => {
  await createEvent(page, "Scontrino", "Rossi");
  await page.getByRole("link", { name: "Nuova spesa" }).click();
  // The editor owns the bottom edge: no tab bar under the Save button.
  await expect(page.getByRole("navigation", { name: "Sezioni dell'evento" })).toHaveCount(0);
  await page.getByRole("radio", { name: "Scontrino" }).click();
  await page.getByRole("button", { name: "Aggiungi voce" }).click();
  await expect(page.getByRole("textbox", { name: "Voce 2" })).toBeFocused();
  await page.getByRole("button", { name: /Rimuovi.* 2/ }).click();
  await expect(page.getByRole("button", { name: "Aggiungi voce" })).toBeFocused();

  await page.getByRole("textbox", { name: "Voce 1" }).fill("Pizza");
  await page.getByLabel("Prezzo").fill("20");
  await page.getByRole("button", { name: "Servizio" }).click();
  await page.keyboard.type("2");
  const sign = page.getByRole("button", { name: "Rendi negativo (sconto)" });
  await sign.click();
  await expect(sign).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Totale scontrino").locator("..")).toContainText("18,00");
});

test("asks before leaving the editor with unsaved changes", async ({ page }) => {
  const url = await createEvent(page, "Bozza", "Rossi");
  await page.getByRole("link", { name: "Nuova spesa" }).click();
  await page.getByLabel("Descrizione").fill("Gelati");

  page.once("dialog", (dialog) => void dialog.dismiss());
  await page.getByRole("link", { name: "Torna alla home" }).click();
  await expect(page.getByLabel("Descrizione")).toHaveValue("Gelati");

  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("link", { name: "Indietro" }).click();
  await page.waitForURL(url);
});
