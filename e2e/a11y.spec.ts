import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createEvent, joinAs } from "./helpers";

test.use({ locale: "it-IT" });

async function audit(page: Page, label: string) {
  // Client-side navigations swap the title a moment after the URL changes.
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const summary = results.violations.map(
    (v) => `${label}: ${v.id} (${v.impact}) ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`,
  );
  expect(summary).toEqual([]);
}

for (const scheme of ["light", "dark"] as const) {
  test(`every page passes axe WCAG 2.2 AA (${scheme})`, async ({ page, browser }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/");
    await audit(page, "home");
    await page.goto("/privacy");
    await audit(page, "privacy");

    const url = await createEvent(page, "Accessibile", "Rossi");
    const other = await joinAs(browser, url, "Bianchi");
    await other.context().close();
    await page.reload();
    await audit(page, "expenses-empty");

    await page.getByRole("link", { name: "Nuova spesa" }).click();
    await audit(page, "editor-equal");
    await page.getByRole("radio", { name: "Scontrino" }).click();
    await audit(page, "editor-itemized");
    await page.getByRole("radio", { name: "Importi", exact: true }).click();
    await audit(page, "editor-exact");
    await page.getByRole("radio", { name: "In parti uguali" }).click();
    await page.getByLabel("Descrizione").fill("Cena");
    await page.getByLabel("Totale", { exact: true }).fill("40");
    await page.getByRole("button", { name: "Salva spesa" }).click();
    await page.waitForURL(url);
    await audit(page, "expenses-list");

    for (const tab of ["balances", "families", "activity", "settings"]) {
      await page.goto(`${url}/${tab}`);
      await audit(page, tab);
    }

    await page.goto(`${url}/balances`);
    await page.getByRole("button", { name: "Registra un pagamento" }).click();
    await expect(page.getByLabel("Chi ha pagato")).toBeFocused();
    await audit(page, "manual-payment");
  });
}
