import { describe, expect, it } from "vitest";
import { cx } from "./cx";

describe("cx", () => {
  it("skips falsy values", () => {
    expect(cx("a", false, null, undefined, "b")).toBe("a b");
  });

  it("lets later Tailwind classes override earlier conflicting ones", () => {
    expect(cx("min-h-12 px-4 text-base", "min-h-11 text-sm")).toBe("px-4 min-h-11 text-sm");
  });

  it("keeps a custom text color next to a font size", () => {
    expect(cx("text-sm", "text-owes")).toBe("text-sm text-owes");
    expect(cx("text-ink-muted", "text-on-brand")).toBe("text-on-brand");
  });
});
