/**
 * Captures mobile screenshots of a running server.
 * Usage: tsx scripts/screenshot.ts <baseUrl> <name>=<path> [...]
 * Pages that need setup (e.g. an event) are driven by the e2e screenshot spec instead.
 */
import { chromium, devices } from "@playwright/test";

async function main() {
  const [baseUrl, ...targets] = process.argv.slice(2);
  if (!baseUrl || targets.length === 0)
    throw new Error("usage: screenshot <baseUrl> name=path ...");
  const browser = await chromium.launch();
  const context = await browser.newContext({ ...devices["iPhone 15"] });
  const page = await context.newPage();
  for (const target of targets) {
    const [name, path = "/"] = target.split("=");
    await page.goto(new URL(path, baseUrl).toString(), { waitUntil: "networkidle" });
    await page.screenshot({ path: `docs/screenshots/${name}.png` });
  }
  await browser.close();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
