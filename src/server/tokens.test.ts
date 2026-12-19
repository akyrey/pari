import { describe, expect, it } from "vitest";
import { generateToken, hashToken, isTokenFormat } from "./tokens";

describe("event tokens", () => {
  it("generates 22-char base64url tokens (128 bits)", () => {
    const token = generateToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(Buffer.from(token, "base64url")).toHaveLength(16);
  });

  it("generates distinct tokens", () => {
    const tokens = new Set(Array.from({ length: 1000 }, generateToken));
    expect(tokens.size).toBe(1000);
  });

  it("hashes with sha256 deterministically", () => {
    const hash = hashToken("AAAAAAAAAAAAAAAAAAAAAA");
    expect(hash).toHaveLength(32);
    expect(Buffer.from(hash).toString("hex")).toBe(
      Buffer.from(hashToken("AAAAAAAAAAAAAAAAAAAAAA")).toString("hex"),
    );
    expect(Buffer.from(hash).equals(Buffer.from(hashToken("AAAAAAAAAAAAAAAAAAAAAB")))).toBe(false);
  });

  it.each([
    ["AAAAAAAAAAAAAAAAAAAAAA", true],
    ["AAAAAAAAAAAAAAAAAAAAA", false],
    ["AAAAAAAAAAAAAAAAAAAAA=", false],
    ["AAAAAAAAAAAAAAAAAAAA/A", false],
    ["", false],
  ])("validates the format of %s", (token, valid) => {
    expect(isTokenFormat(token)).toBe(valid);
  });
});
