import { expect, test } from "@playwright/test";
import { createEvent, joinAs } from "./helpers";

test.use({ locale: "it-IT" });

test("settle an event with Pagato, reopen after an edit, and get a refund plan", async ({
  page,
  browser,
}, testInfo) => {
  const url = await createEvent(page, "Cena da Mario", "Rossi");
  const bianchi = await joinAs(browser, url, "Bianchi");
  await page.reload();

  await page.getByRole("link", { name: "Nuova spesa" }).click();
  await page.getByLabel("Descrizione").fill("Pizzeria");
  await page.getByLabel("Totale", { exact: true }).fill("60");
  await page.getByRole("button", { name: "Salva spesa" }).click();
  await page.waitForURL(url);

  // Bianchi owes Rossi 30 € and can pay with Satispay.
  await bianchi.goto(`${url}/balances`);
  const plan = bianchi.getByRole("region", { name: "Come saldare" });
  await expect(plan.getByText("30,00 €").first()).toBeVisible();
  const link =
    "https://www.satispay.com/app/match/link/user/S6Y-CON--ROSSI1?amount=3000&currency=EUR";
  if (testInfo.project.name === "mobile") {
    await expect(plan.getByRole("link", { name: "Paga 30,00 € con Satispay" })).toHaveAttribute(
      "href",
      link,
    );
  } else {
    await expect(
      plan.getByRole("img", { name: /Codice QR per pagare 30,00 € a Rossi/ }),
    ).toBeVisible();
  }

  await bianchi.getByRole("checkbox", { name: /Segna come pagato/ }).check();
  await expect(bianchi.getByText("Conti chiusi", { exact: true })).toBeVisible();
  await expect(bianchi.getByText("Conti chiusi: tutti i saldi sono a zero.")).toBeAttached();
  await expect(bianchi.getByText("Nessun pagamento da fare")).toBeVisible();
  await expect(bianchi.getByRole("checkbox", { name: /come non pagato/ })).toBeDisabled();

  // Rossi sees the settled event, reopens it and lowers the total: Rossi now owes a refund.
  await page.goto(`${url}/balances`);
  await expect(page.getByText("Conti chiusi", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Riapri" }).click();
  await expect(page.getByText("Conti chiusi", { exact: true })).toHaveCount(0);
  await page.goto(url);
  await page.getByRole("link", { name: /Pizzeria/ }).click();
  await page.getByLabel("Totale", { exact: true }).fill("40");
  await page.getByRole("button", { name: "Salva spesa" }).click();
  await page.waitForURL(url);
  await page.goto(`${url}/balances`);
  const refund = page.getByRole("region", { name: "Come saldare" });
  await expect(refund.getByText("10,00 €", { exact: true })).toBeVisible();
  await expect(refund.getByText(/Bianchi non ha ancora un link Satispay/)).toBeVisible();

  // Unticking the recorded payment brings back the original debt (20 € with the new total).
  await page.getByRole("checkbox", { name: /come non pagato/ }).uncheck();
  await expect(refund.getByText("20,00 €", { exact: true })).toBeVisible();
  await bianchi.context().close();
});
