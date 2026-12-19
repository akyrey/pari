import { describe, expect, it } from "vitest";
import { signParams, verifyParams } from "./signing";

const SECRET = "x".repeat(32);
const NOW = 1_800_000_000_000;

describe("signed storage URLs", () => {
  it("verifies its own signature before expiry", () => {
    const params = signParams({ path: "events/a/b", mime: "image/webp" }, 3600, SECRET, NOW);
    expect(params.exp).toBe(String(NOW / 1000 + 3600));
    expect(verifyParams(params, SECRET, NOW + 1000)).toEqual({
      path: "events/a/b",
      mime: "image/webp",
    });
  });

  it("rejects tampering, expiry, a wrong secret and missing fields", () => {
    const params = signParams({ path: "events/a/b", mime: "image/webp" }, 60, SECRET, NOW);
    expect(verifyParams({ ...params, path: "events/a/c" }, SECRET, NOW)).toBeNull();
    expect(verifyParams({ ...params, mime: "text/html" }, SECRET, NOW)).toBeNull();
    expect(verifyParams(params, SECRET, NOW + 61_000)).toBeNull();
    expect(verifyParams(params, "y".repeat(32), NOW)).toBeNull();
    const { sig: _sig, ...unsigned } = params;
    expect(verifyParams(unsigned, SECRET, NOW)).toBeNull();
    expect(verifyParams({ ...params, sig: "short" }, SECRET, NOW)).toBeNull();
  });

  it("does not let field boundaries shift between keys and values", () => {
    const params = signParams({ op: "get", path: "P" }, 60, SECRET, NOW);
    const { op: _op, path: _path, ...rest } = params;
    expect(verifyParams({ ...rest, "op=get&path": "P" }, SECRET, NOW)).toBeNull();
  });
});
