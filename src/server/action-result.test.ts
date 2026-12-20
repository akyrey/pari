import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { MoneyError } from "@/lib/money/errors";
import { runAction } from "./action-result";
import { DomainError } from "./errors";

describe("runAction", () => {
  it("wraps a successful result", async () => {
    expect(await runAction(async () => 42)).toEqual({ ok: true, data: 42 });
  });

  it("maps domain and money errors to their codes", async () => {
    expect(
      await runAction(async () => {
        throw new DomainError("duplicate_name", "dup");
      }),
    ).toEqual({ ok: false, error: "duplicate_name" });
    expect(
      await runAction(async () => {
        throw new MoneyError("payers_mismatch", "x", { differenceCents: 5 });
      }),
    ).toEqual({ ok: false, error: "payers_mismatch", details: { differenceCents: 5 } });
  });

  it("maps validation errors to field errors", async () => {
    const result = await runAction(async () =>
      z.object({ name: z.string().min(1, "required") }).parse({ name: "" }),
    );
    expect(result).toEqual({
      ok: false,
      error: "invalid_input",
      fieldErrors: { name: "required" },
    });
  });

  it("reports database timeouts and lock waits as busy so the user can retry", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (const code of [
      "55P03",
      "57014",
      "25P03",
      "CONNECT_TIMEOUT",
      "CONNECTION_CLOSED",
      "ECONNRESET",
    ]) {
      const cause = Object.assign(new Error("canceling statement"), { code });
      const result = await runAction(async () => {
        throw new Error("Failed query", { cause });
      });
      expect(result).toEqual({ ok: false, error: "busy" });
    }
    spy.mockRestore();
  });

  it("hides unexpected errors behind a generic code and logs them", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(
      await runAction(async () => {
        throw new Error("db down");
      }),
    ).toEqual({ ok: false, error: "unexpected" });
    expect(spy).toHaveBeenCalledOnce();
    spy.mockRestore();
  });
});
