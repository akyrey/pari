import { expect, test } from "@playwright/test";

test("home page shows the app name", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pari");
  await expect(
    page
      .getByRole("heading", { name: "My events" })
      .or(page.getByRole("heading", { name: "I miei eventi" })),
  ).toBeVisible();
});

test.describe("in Italian", () => {
  test.use({ locale: "it-IT" });

  test("the language switch translates the app and is remembered", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Nuovo evento" })).toBeVisible();
    const switcher = page.getByRole("group", { name: "Lingua" }).first();
    await switcher.getByRole("button", { name: "English" }).click();
    await expect(page.getByRole("heading", { name: "New event" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "New event" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page
      .getByRole("group", { name: "Language" })
      .first()
      .getByRole("button", { name: "Italiano" })
      .click();
    await expect(page.getByRole("heading", { name: "Nuovo evento" })).toBeVisible();
  });

  test("a saved profile fills the new-event form without reloading", async ({ page }) => {
    await page.goto("/");
    const form = page.getByRole("region", { name: "Nuovo evento" });
    await expect(form.getByLabel("Nome della famiglia")).toHaveValue("");

    await page.getByText("Il mio profilo").click();
    await page.locator("#profile-name").fill("Gialli");
    await page.locator("#profile-weight").fill("3,5");
    await page.getByRole("button", { name: "Salva", exact: true }).click();

    await expect(form.getByText("Come Gialli · 3,5 persone")).toBeVisible();
    await expect(form.getByLabel("Nome della famiglia")).toHaveCount(0);
  });

  test("head counts accept a decimal comma", async ({ page }) => {
    await page.goto("/");
    const form = page.getByRole("region", { name: "Nuovo evento" });
    const weight = form.getByLabel("Persone");
    await weight.fill("");
    await weight.pressSequentially("1,5");
    await expect(weight).toHaveValue("1,5");
    await weight.pressSequentially("x");
    await expect(weight).toHaveValue("1,5");

    await form.getByLabel("Nome dell'evento").fill("Virgola");
    await form.getByLabel("Nome della famiglia").fill("Neri");
    await form.getByRole("button", { name: "Crea evento" }).click();
    await page.waitForURL(/\/e\/[A-Za-z0-9_-]{22}$/);
    await page
      .getByRole("dialog", { name: "Chi sei?" })
      .getByRole("button", { name: "Neri" })
      .click();
    await page.getByRole("link", { name: "Famiglie" }).click();
    await expect(page.getByText(/1,5/).first()).toBeVisible();
  });
});
