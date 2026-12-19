import { describe, expect, it } from "vitest";
import { eventInputSchema, familyInputSchema } from "./schemas";

describe("eventInputSchema", () => {
  it("trims the name and accepts a calendar date", () => {
    expect(eventInputSchema.parse({ name: "  Cena  ", date: "2026-12-14" })).toEqual({
      name: "Cena",
      date: "2026-12-14",
    });
  });

  it.each([
    [{ name: "", date: "2026-12-14" }],
    [{ name: "x".repeat(81), date: "2026-12-14" }],
    [{ name: "Cena", date: "2026-02-31" }],
    [{ name: "Cena", date: "14/12/2026" }],
  ])("rejects %o", (input) => {
    expect(eventInputSchema.safeParse(input).success).toBe(false);
  });
});

describe("familyInputSchema", () => {
  it("parses a Satispay link into its id", () => {
    expect(
      familyInputSchema.parse({
        name: " Rossi ",
        weight: "2.5",
        satispayLink: "https://web.satispay.com/download/qrcode/ROSSI-1234",
      }),
    ).toEqual({ name: "Rossi", weight: 2.5, satispayId: "ROSSI-1234" });
  });

  it("defaults the weight to 1 and accepts an empty Satispay link", () => {
    expect(familyInputSchema.parse({ name: "Verdi", satispayLink: "" })).toEqual({
      name: "Verdi",
      weight: 1,
      satispayId: null,
    });
  });

  it("accepts a comma decimal weight", () => {
    expect(familyInputSchema.parse({ name: "Verdi", weight: "1,5" }).weight).toBe(1.5);
  });

  it.each([
    [{ name: "", weight: 1 }, "name"],
    [{ name: "x".repeat(41), weight: 1 }, "name"],
    [{ name: "Verdi", weight: 0 }, "weight"],
    [{ name: "Verdi", weight: 20.5 }, "weight"],
    [{ name: "Verdi", weight: 1.25 }, "weight"],
    [{ name: "Verdi", weight: 1, satispayLink: "https://evil.example/x" }, "satispayLink"],
  ])("rejects %o on %s", (input, field) => {
    const result = familyInputSchema.safeParse(input);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual([field]);
  });
});
