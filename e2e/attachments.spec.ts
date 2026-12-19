import { expect, test, type Page } from "@playwright/test";
import { createEvent, joinAs } from "./helpers";

test.use({ locale: "it-IT" });

const GPS_MARKER = "GPS-45.4642N-9.1900E-SECRET";

/** A real 2400×1800 JPEG from the browser, with an APP1 "Exif" segment carrying a GPS marker. */
async function jpegWithExif(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 2400;
    canvas.height = 1800;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#0e8656";
    context.fillRect(0, 0, 2400, 1800);
    context.fillStyle = "#ffffff";
    context.font = "bold 200px sans-serif";
    context.fillText("SCONTRINO", 300, 1000);
    return canvas.toDataURL("image/jpeg", 0.9).split(",")[1]!;
  });
  const jpeg = Buffer.from(base64, "base64");
  const tiff = Buffer.concat([
    Buffer.from("MM\0*\0\0\0\x08\0\0", "latin1"), // big-endian TIFF header, empty IFD
    Buffer.from(GPS_MARKER, "latin1"),
  ]);
  const payload = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]);
  const length = Buffer.alloc(2);
  length.writeUInt16BE(payload.length + 2);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1]), length, payload]);
  return Buffer.concat([jpeg.subarray(0, 2), app1, jpeg.subarray(2)]);
}

test("receipt photo: attach, strip metadata, view on another phone, survive delete/restore", async ({
  page,
  browser,
}) => {
  const url = await createEvent(page, "Pizzata", "Rossi");
  const other = await joinAs(browser, url, "Bianchi");
  await page.reload();
  const photo = await jpegWithExif(page);
  expect(photo.includes(GPS_MARKER)).toBe(true);

  // New expense: the photo is queued and uploaded right after saving.
  await page.getByRole("link", { name: "Nuova spesa" }).click();
  await page.getByLabel("Descrizione").fill("Pizze");
  await page.getByLabel("Totale", { exact: true }).fill("40");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Aggiungi foto o PDF" }).click();
  await (await chooser).setFiles({ name: "scontrino.jpg", mimeType: "image/jpeg", buffer: photo });
  await expect(page.getByText("Verrà caricata quando salvi").first()).toBeVisible();
  await page.getByRole("button", { name: "Salva spesa" }).click();
  await page.waitForURL(url);
  await expect(page.getByRole("link", { name: /Pizze/ })).toContainText("1 ricevuta");

  // The stored file is a downsized re-encode without EXIF/GPS.
  await page.getByRole("link", { name: /Pizze/ }).click();
  const thumb = page.getByRole("button", { name: "Apri ricevuta 1" });
  await expect(thumb).toBeVisible();
  const src = await thumb.locator("img").getAttribute("src");
  const stored = Buffer.from(await (await page.request.get(src!)).body());
  expect(stored.includes(GPS_MARKER)).toBe(false);
  expect(stored.includes(Buffer.from("Exif"))).toBe(false);
  expect(stored.length).toBeLessThan(500 * 1024);
  await thumb.click();
  const viewer = page.getByRole("dialog", { name: "Ricevuta 1 di 1" });
  const size = await viewer.getByRole("img").evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    return [img.naturalWidth, img.naturalHeight];
  });
  expect(size).toEqual([1600, 1200]);
  await viewer.getByRole("button", { name: "Chiudi" }).click();
  await expect(viewer).toBeHidden();

  // On an existing expense a PDF uploads immediately and opens in a new tab.
  const pdf = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n", "latin1");
  await page
    .getByTestId("attachment-input")
    .setInputFiles({ name: "fattura.pdf", mimeType: "application/pdf", buffer: pdf });
  const pdfLink = page.getByRole("link", { name: "Apri PDF 2 in una nuova scheda" });
  await expect(pdfLink).toHaveAttribute("target", "_blank");
  await expect(pdfLink).toHaveAttribute("rel", "noopener noreferrer");

  // The other phone sees the receipt through polling.
  await expect(other.getByRole("link", { name: /Pizze/ })).toContainText("2 ricevute", {
    timeout: 15_000,
  });
  await other.getByRole("link", { name: /Pizze/ }).click();
  await expect(other.getByRole("button", { name: "Apri ricevuta 1" })).toBeVisible();
  await other.context().close();

  // Attachments follow the expense through delete and undo.
  await page.getByRole("button", { name: "Elimina spesa" }).click();
  await expect(page.getByRole("link", { name: /Pizze/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Annulla" }).click();
  await expect(page.getByRole("link", { name: /Pizze/ })).toContainText("2 ricevute");

  // Deleting a single receipt asks first.
  await page.getByRole("link", { name: /Pizze/ }).click();
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Elimina ricevuta 2" }).click();
  await expect(page.getByRole("link", { name: "Apri PDF 2 in una nuova scheda" })).toHaveCount(0);

  // Once settled the event is read-only, but receipts can still be opened (and closed).
  await page.goto(`${url}/balances`);
  await page.getByRole("checkbox", { name: /Segna come pagato/ }).check();
  await expect(page.getByText("Conti chiusi", { exact: true })).toBeVisible();
  await page.goto(url);
  await page.getByRole("link", { name: /Pizze/ }).click();
  await expect(page.getByRole("button", { name: "Aggiungi foto o PDF" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Elimina ricevuta 1" })).toHaveCount(0);
  await page.getByRole("button", { name: "Apri ricevuta 1" }).click();
  const readOnlyViewer = page.getByRole("dialog", { name: "Ricevuta 1 di 1" });
  await expect(readOnlyViewer.getByRole("button", { name: "Chiudi" })).toBeFocused();
  await readOnlyViewer.getByRole("button", { name: "Chiudi" }).click();
  await expect(readOnlyViewer).toBeHidden();
});

test("rejects unsupported files with a clear message", async ({ page }) => {
  await createEvent(page, "Errori", "Rossi");
  await page.getByRole("link", { name: "Nuova spesa" }).click();
  await page
    .getByTestId("attachment-input")
    .setInputFiles({ name: "note.txt", mimeType: "text/plain", buffer: Buffer.from("ciao") });
  await expect(page.getByText("Puoi allegare solo foto o PDF")).toHaveAttribute("role", "alert");
});

test("signed file URLs and the cleanup cron refuse unauthenticated calls", async ({ request }) => {
  expect((await request.get("/api/files?op=get&path=x&exp=1&sig=x")).status()).toBe(403);
  expect((await request.get("/api/cron/cleanup")).status()).toBe(401);
  const ok = await request.get("/api/cron/cleanup", {
    headers: { Authorization: "Bearer e2e-cron-secret-not-for-production-use-0000" },
  });
  expect(ok.status()).toBe(200);
  expect(await ok.json()).toEqual({
    purged: expect.any(Number),
    rateLimitRows: expect.any(Number),
    activityRows: expect.any(Number),
  });
});
