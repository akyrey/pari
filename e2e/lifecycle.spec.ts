import { expect, test } from "@playwright/test";
import { createEvent, joinAs } from "./helpers";

test.use({ locale: "it-IT" });

test("archive makes the event read-only; reactivate restores it", async ({ page }) => {
  const url = await createEvent(page, "Archivio", "Rossi");
  await page.goto(`${url}/settings`);
  await page.getByRole("button", { name: "Archivia evento" }).click();
  await expect(page.getByText("Questo evento è archiviato")).toBeVisible();
  await page.goto(url);
  await expect(page.getByRole("link", { name: "Nuova spesa" })).toHaveCount(0);

  await page.goto(`${url}/settings`);
  await page.getByRole("button", { name: "Riattiva evento" }).click();
  await expect(page.getByRole("button", { name: "Archivia evento" })).toBeVisible();
  await page.goto(url);
  await expect(page.getByRole("link", { name: "Nuova spesa" })).toBeVisible();
});

test("permanent delete needs the typed name and reaches the other phones", async ({
  page,
  browser,
}) => {
  const url = await createEvent(page, "Da cancellare", "Rossi");
  const other = await joinAs(browser, url, "Bianchi");

  await page.goto(`${url}/settings`);
  const confirm = page.getByLabel("Scrivi «Da cancellare» per confermare");
  const remove = page.getByRole("button", { name: "Elimina per sempre" });
  await confirm.fill("Da cancel");
  await expect(remove).toBeDisabled();
  await confirm.fill("da cancellare");
  await remove.click();
  await page.waitForURL((u) => u.pathname === "/");
  await expect(page.getByRole("link", { name: /Da cancellare/ })).toHaveCount(0);

  await expect(other.getByText("Evento non trovato")).toBeVisible({ timeout: 15_000 });
  await other.context().close();
  await page.goto(url);
  await expect(page.getByText("Evento non trovato")).toBeVisible();
});
