import { describe, expect, it } from "vitest";
import { cleanText } from "./text";

describe("cleanText", () => {
  it("removes control and bidi override characters and trims", () => {
    expect(cleanText("  Ros\u202Esi\u0007 \n")).toBe("Rossi");
  });

  it("keeps accents and emoji", () => {
    expect(cleanText("Famiglia Lucà 👨‍👩‍👧")).toBe("Famiglia Lucà 👨‍👩‍👧");
  });
});
