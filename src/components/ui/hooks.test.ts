// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useCopy } from "./use-copy";
import { useMediaQuery } from "./use-media-query";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useCopy", () => {
  it("reports which button copied, then resets", async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const { result } = renderHook(() => useCopy());
    await act(() => result.current.copy("msg", "Ciao"));
    expect(writeText).toHaveBeenCalledWith("Ciao");
    expect(result.current.state).toEqual({ key: "msg", ok: true });
    act(() => vi.advanceTimersByTime(2_000));
    expect(result.current.state).toBeNull();
  });

  it("reports a failed copy", async () => {
    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error()) },
    });
    const { result } = renderHook(() => useCopy());
    await act(() => result.current.copy("amount", "42,50"));
    expect(result.current.state).toEqual({ key: "amount", ok: false });
  });
});

describe("useMediaQuery", () => {
  it("follows matchMedia changes", () => {
    let listener: (() => void) | undefined;
    let matches = true;
    vi.stubGlobal("matchMedia", (query: string) => ({
      get matches() {
        return matches;
      },
      media: query,
      addEventListener: (_: string, cb: () => void) => {
        listener = cb;
      },
      removeEventListener: vi.fn(),
    }));
    const { result } = renderHook(() => useMediaQuery("(pointer: coarse)"));
    expect(result.current).toBe(true);
    matches = false;
    act(() => listener?.());
    expect(result.current).toBe(false);
  });
});
