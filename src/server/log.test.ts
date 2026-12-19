import { describe, expect, it, vi } from "vitest";
import { logError, scrubTokens } from "./log";

describe("scrubTokens", () => {
  it("redacts event tokens in paths and API urls", () => {
    expect(scrubTokens("GET /e/AbCdEfGhIjKlMnOpQrStUv/families")).toBe("GET /e/[token]/families");
    expect(scrubTokens("/api/e/AbCdEfGhIjKlMnOpQrStUv/revision?x=1")).toBe(
      "/api/e/[token]/revision?x=1",
    );
  });

  it("leaves other text alone", () => {
    expect(scrubTokens("/privacy")).toBe("/privacy");
  });
});

describe("logError", () => {
  it("writes structured JSON without tokens or stack-embedded tokens", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    logError("action failed", new Error("boom at /e/AbCdEfGhIjKlMnOpQrStUv"), {
      path: "/e/AbCdEfGhIjKlMnOpQrStUv",
    });
    const line = String(spy.mock.calls[0]?.[0]);
    expect(JSON.parse(line)).toMatchObject({
      level: "error",
      message: "action failed",
      path: "/e/[token]",
    });
    expect(line).not.toContain("AbCdEfGhIjKlMnOpQrStUv");
    spy.mockRestore();
  });
});
