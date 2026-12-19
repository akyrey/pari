/**
 * Renders the PWA icons from src/app/icon.svg with Playwright's Chromium (no image deps):
 *   pnpm tsx scripts/icons.ts
 */
import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const SOURCE = "src/app/icon.svg";
const TARGETS = [
  { path: "public/icons/icon-192.png", size: 192, maskable: false },
  { path: "public/icons/icon-512.png", size: 512, maskable: false },
  { path: "public/icons/maskable-512.png", size: 512, maskable: true },
  { path: "src/app/apple-icon.png", size: 180, maskable: true },
] as const;

async function main() {
  const svg = await readFile(SOURCE, "utf8");
  const browser = await chromium.launch();
  try {
    for (const target of TARGETS) {
      const page = await browser.newPage({ viewport: { width: target.size, height: target.size } });
      // Maskable and Apple icons are full-bleed squares: the OS applies its own mask.
      const art = target.maskable ? svg.replace('rx="116"', 'rx="0"') : svg;
      await page.setContent(
        `<style>html,body{margin:0;background:transparent}svg{display:block;width:100vw;height:100vh}</style>${art}`,
      );
      await page.screenshot({ path: target.path, omitBackground: !target.maskable });
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
