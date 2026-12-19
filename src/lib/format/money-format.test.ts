import { describe, expect, it } from "vitest";
import {
  formatCents,
  formatLongDate,
  formatPlainAmount,
  formatShortDate,
  parseEuroInput,
} from "./money-format";

const nbsp = /\u00a0/g;

describe("formatCents", () => {
  it("formats euros for Italian", () => {
    expect(formatCents(4250, "it").replace(nbsp, " ")).toBe("42,50 €");
    expect(formatCents(123456, "it").replace(nbsp, " ")).toBe("1234,56 €");
  });

  it("formats euros for English", () => {
    expect(formatCents(4250, "en")).toBe("€42.50");
    expect(formatCents(-5, "en")).toBe("-€0.05");
  });
});

describe("formatShortDate", () => {
  it("formats day/month", () => {
    expect(formatShortDate("2026-12-14", "it")).toBe("14/12");
    expect(formatShortDate("2026-03-05", "en")).toBe("05/03");
  });
});

describe("parseEuroInput", () => {
  it.each([
    ["42", 4200],
    ["42,5", 4250],
    ["42.50", 4250],
    [" 1.234,56 ", 123456],
    ["1,234.56", 123456],
    ["0,07", 7],
    ["€ 3,20", 320],
    ["3,20 €", 320],
    ["1.234.567", 123456700],
    ["10000000", 1000000000],
  ])("parses %s", (input, cents) => {
    expect(parseEuroInput(input)).toBe(cents);
  });

  it.each([
    "",
    "abc",
    "1,234",
    "4,555",
    "-3",
    "1.2.3",
    "1,234.567,89",
    "99999999999999999",
    ",50",
    "4 2",
    "1 5,00",
    "0.123,45",
    "10000001",
    "--3",
  ])("rejects %s", (input) => {
    expect(parseEuroInput(input)).toBeNull();
  });
});

describe("formatLongDate", () => {
  it("formats a long calendar date", () => {
    expect(formatLongDate("2026-12-14", "it")).toBe("14 dicembre 2026");
    expect(formatLongDate("2026-12-14", "en")).toBe("14 December 2026");
  });
});

describe("parseEuroInput with allowNegative", () => {
  it.each([
    ["-5,00", -500],
    ["−2,5", -250],
    ["- 1,10", -110],
    ["3", 300],
  ])("parses %s", (input, cents) => {
    expect(parseEuroInput(input, { allowNegative: true })).toBe(cents);
  });
});

describe("date validation", () => {
  it("rejects impossible or malformed dates", () => {
    expect(() => formatShortDate("2026-02-31", "it")).toThrow(RangeError);
    expect(() => formatLongDate("yesterday", "it")).toThrow(RangeError);
  });
});

describe("formatPlainAmount", () => {
  it("formats cents as a bare amount for pasting into a payment app", () => {
    expect(formatPlainAmount(4250, "it")).toBe("42,50");
    expect(formatPlainAmount(123456, "it")).toBe("1234,56");
    expect(formatPlainAmount(5, "en")).toBe("0.05");
  });
});
