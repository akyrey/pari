import { describe, expect, it } from "vitest";
import { cleanText, labelSchema } from "./text";

describe("cleanText", () => {
  it("removes control and bidi override characters and trims", () => {
    expect(cleanText("  Ros\u202Esi\u0007 \n")).toBe("Rossi");
  });

  it("keeps accents and emoji", () => {
    expect(cleanText("Famiglia Lucà 👨‍👩‍👧")).toBe("Famiglia Lucà 👨‍👩‍👧");
  });
});

describe("labelSchema", () => {
  it("rejects oversized raw input before cleaning it", () => {
    const padded = "a" + "\u0000".repeat(1000);
    expect(labelSchema(10).safeParse(padded).success).toBe(false);
    expect(labelSchema(10).parse(" Pizza ")).toBe("Pizza");
  });
});
