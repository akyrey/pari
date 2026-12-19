import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, resolveLocale } from "./locale";

describe("resolveLocale", () => {
  it("defaults to Italian", () => {
    expect(DEFAULT_LOCALE).toBe("it");
    expect(resolveLocale(undefined, undefined)).toBe("it");
  });

  it("prefers a supported locale cookie over Accept-Language", () => {
    expect(resolveLocale("en", "it-IT,it;q=0.9")).toBe("en");
  });

  it("ignores an unsupported cookie value", () => {
    expect(resolveLocale("fr", "en-US,en;q=0.8")).toBe("en");
  });

  it("picks the highest-quality supported language", () => {
    expect(resolveLocale(undefined, "fr-FR;q=1, en-GB;q=0.7, it;q=0.9")).toBe("it");
    expect(resolveLocale(undefined, "de, en;q=0.5")).toBe("en");
  });

  it("falls back to the default for unsupported or malformed headers", () => {
    expect(resolveLocale(undefined, "de-DE,fr")).toBe("it");
    expect(resolveLocale(undefined, ";;;q=abc")).toBe("it");
  });
});
