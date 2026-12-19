import { describe, expect, it } from "vitest";
import { formatDiffValue } from "./activity-diff";

describe("formatDiffValue", () => {
  it("formats cent fields as money", () => {
    expect(formatDiffValue("totalCents", 8500, "en")).toBe("€85.00");
  });

  it("shows empty values as a dash and keeps others as text", () => {
    expect(formatDiffValue("satispay", null, "it")).toBe("—");
    expect(formatDiffValue("name", "Rossi", "it")).toBe("Rossi");
    expect(formatDiffValue("weight", 2.5, "it")).toBe("2.5");
    expect(formatDiffValue("included", ["a", "b"], "it")).toBe("a, b");
  });
});
