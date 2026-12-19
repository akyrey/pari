import { describe, expect, it } from "vitest";
import { buildSatispayLink, parseSatispayLink, satispay } from "./satispay";

describe("parseSatispayLink", () => {
  it("extracts the id from a QR-code download link", () => {
    expect(parseSatispayLink("https://web.satispay.com/download/qrcode/S6Y-CON--1A2B3C4D")).toEqual(
      {
        ok: true,
        value: "S6Y-CON--1A2B3C4D",
      },
    );
  });

  it("extracts the id from a match link, ignoring its query", () => {
    expect(
      parseSatispayLink(
        "  https://www.satispay.com/app/match/link/user/S6Y-CON--ABCD?amount=100&currency=EUR \n",
      ),
    ).toEqual({ ok: true, value: "S6Y-CON--ABCD" });
  });

  it("accepts a trailing slash", () => {
    expect(parseSatispayLink("https://web.satispay.com/download/qrcode/ABCD1234/")).toEqual({
      ok: true,
      value: "ABCD1234",
    });
  });

  it.each([
    ["not a url", "hello", "invalid_url"],
    ["http instead of https", "http://web.satispay.com/download/qrcode/ABCD1234", "invalid_url"],
    ["another host", "https://evil.example/download/qrcode/ABCD1234", "unsupported_host"],
    [
      "a look-alike host",
      "https://web.satispay.com.evil.example/download/qrcode/ABCD1234",
      "unsupported_host",
    ],
    [
      "credentials in the url",
      "https://user@web.satispay.com/download/qrcode/ABCD1234",
      "invalid_url",
    ],
    ["an unknown path", "https://www.satispay.com/it/ABCD1234", "unsupported_path"],
    [
      "a path on the wrong host",
      "https://web.satispay.com/app/match/link/user/ABCD1234",
      "unsupported_path",
    ],
    ["an id that is too short", "https://web.satispay.com/download/qrcode/AB", "invalid_id"],
    [
      "an id with bad characters",
      "https://web.satispay.com/download/qrcode/AB%3Cscript",
      "invalid_id",
    ],
    [
      "an id that is too long",
      `https://web.satispay.com/download/qrcode/${"A".repeat(65)}`,
      "invalid_id",
    ],
  ])("rejects %s", (_name, input, error) => {
    expect(parseSatispayLink(input)).toEqual({ ok: false, error });
  });
});

describe("buildSatispayLink", () => {
  it("builds a match link with the amount in cents", () => {
    expect(buildSatispayLink("S6Y-CON--ABCD", 4250)).toBe(
      "https://www.satispay.com/app/match/link/user/S6Y-CON--ABCD?amount=4250&currency=EUR",
    );
  });

  it("round-trips through the parser", () => {
    const parsed = parseSatispayLink(buildSatispayLink("ABCD-1234", 100));
    expect(parsed).toEqual({ ok: true, value: "ABCD-1234" });
  });

  it("rejects invalid ids and amounts", () => {
    expect(() => buildSatispayLink("bad id", 100)).toThrow();
    expect(() => buildSatispayLink("ABCD1234", 0)).toThrow();
    expect(() => buildSatispayLink("ABCD1234", 10.5)).toThrow();
  });
});

describe("satispay payment method", () => {
  it("exposes the PaymentMethod interface", () => {
    expect(satispay.kind).toBe("satispay");
    expect(satispay.label).toBe("Satispay");
    expect(satispay.parse("https://web.satispay.com/download/qrcode/ABCD1234")).toEqual({
      ok: true,
      value: "ABCD1234",
    });
    expect(satispay.buildLink("ABCD1234", 500)).toContain("amount=500");
  });
});
