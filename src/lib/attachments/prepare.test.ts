import { describe, expect, it, vi } from "vitest";
import {
  classifyFile,
  fitWithin,
  MAX_IMAGE_EDGE,
  PrepareError,
  prepareUpload,
  type ImageCodec,
} from "./prepare";

const file = (type: string, name: string, size = 100) => ({ type, name, size }) as unknown as File;

describe("fitWithin", () => {
  it("scales the long edge down to the limit, keeping the aspect ratio", () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
    expect(fitWithin(1000, 3, 100)).toEqual({ width: 100, height: 1 });
  });

  it("never upscales", () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });
});

describe("classifyFile", () => {
  it("recognises images, PDFs and HEIC by type or extension", () => {
    expect(classifyFile(file("image/jpeg", "a.jpg"))).toBe("image");
    expect(classifyFile(file("image/png", "a.png"))).toBe("image");
    expect(classifyFile(file("application/pdf", "r.pdf"))).toBe("pdf");
    expect(classifyFile(file("", "r.PDF"))).toBe("pdf");
    expect(classifyFile(file("image/heic", "IMG_1.HEIC"))).toBe("heic");
    expect(classifyFile(file("", "IMG_1.heif"))).toBe("heic");
    expect(classifyFile(file("text/plain", "a.txt"))).toBe("unsupported");
    expect(classifyFile(file("image/svg+xml", "a.svg"))).toBe("unsupported");
  });
});

function codec(overrides: Partial<ImageCodec> = {}): ImageCodec {
  return {
    decode: vi.fn(async () => ({ width: 4000, height: 3000, close: () => undefined })),
    encode: vi.fn(async (_image, _size, mime: string, quality: number) => ({
      type: mime,
      size: quality > 0.7 ? 900_000 : 300_000,
    })) as unknown as ImageCodec["encode"],
    ...overrides,
  };
}

describe("prepareUpload", () => {
  it("re-encodes images to WebP at 1600 px, lowering quality when too large", async () => {
    const images = codec();
    const result = await prepareUpload(file("image/jpeg", "a.jpg", 5_000_000), images);
    expect(result.mime).toBe("image/webp");
    expect(result.blob.size).toBe(300_000);
    expect(images.encode).toHaveBeenNthCalledWith(
      1,
      expect.anything(),
      { width: MAX_IMAGE_EDGE, height: 1200 },
      "image/webp",
      0.8,
    );
  });

  it("falls back to JPEG when the browser cannot encode WebP", async () => {
    const images = codec({
      encode: vi.fn(async (_i, _s, mime: string) => ({
        type: mime === "image/webp" ? "image/png" : mime,
        size: 200_000,
      })) as unknown as ImageCodec["encode"],
    });
    const result = await prepareUpload(file("image/png", "a.png"), images);
    expect(result.mime).toBe("image/jpeg");
  });

  it("passes PDFs through and enforces their size", async () => {
    const pdf = file("application/pdf", "r.pdf", 1000);
    expect(await prepareUpload(pdf, codec())).toEqual({ blob: pdf, mime: "application/pdf" });
    await expect(
      prepareUpload(file("application/pdf", "r.pdf", 6 * 1024 * 1024), codec()),
    ).rejects.toMatchObject({ code: "too_large" });
  });

  it("explains HEIC files the browser cannot decode, and rejects other types", async () => {
    const failing = codec({
      decode: vi.fn(async () => {
        throw new Error("cannot decode");
      }),
    });
    await expect(prepareUpload(file("image/heic", "a.heic"), failing)).rejects.toMatchObject({
      code: "heic_unsupported",
    });
    await expect(prepareUpload(file("image/jpeg", "a.jpg"), failing)).rejects.toMatchObject({
      code: "unreadable",
    });
    await expect(prepareUpload(file("text/plain", "a.txt"), codec())).rejects.toBeInstanceOf(
      PrepareError,
    );
  });

  it("decodes HEIC where the browser supports it (Safari)", async () => {
    const result = await prepareUpload(file("image/heic", "a.heic"), codec());
    expect(result.mime).toBe("image/webp");
  });

  it("gives up when even the lowest quality is too large", async () => {
    const huge = codec({
      encode: vi.fn(async (_i, _s, mime: string) => ({
        type: mime,
        size: 10_000_000,
      })) as unknown as ImageCodec["encode"],
    });
    await expect(prepareUpload(file("image/jpeg", "a.jpg"), huge)).rejects.toMatchObject({
      code: "too_large",
    });
  });
});
