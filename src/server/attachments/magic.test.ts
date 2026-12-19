import { describe, expect, it } from "vitest";
import { sniffMime } from "./magic";

const bytes = (...values: (number | string)[]) =>
  Uint8Array.from(
    values.flatMap((v) => (typeof v === "string" ? [...v].map((c) => c.charCodeAt(0)) : [v])),
  );

describe("sniffMime", () => {
  it("recognises JPEG, WebP and PDF by their magic bytes", () => {
    expect(sniffMime(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10))).toBe("image/jpeg");
    expect(sniffMime(bytes("RIFF", 0x24, 0, 0, 0, "WEBPVP8 "))).toBe("image/webp");
    expect(sniffMime(bytes("%PDF-1.7\n"))).toBe("application/pdf");
  });

  it("rejects everything else, including look-alikes and short input", () => {
    expect(sniffMime(bytes("RIFF", 0, 0, 0, 0, "WAVE"))).toBeNull();
    expect(sniffMime(bytes(0x89, "PNG\r\n", 0x1a, "\n"))).toBeNull();
    expect(sniffMime(bytes("<svg xmlns"))).toBeNull();
    expect(sniffMime(bytes(0xff, 0xd8))).toBeNull();
    expect(sniffMime(new Uint8Array())).toBeNull();
  });
});
