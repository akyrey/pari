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
