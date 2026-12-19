import { describe, expect, it, vi } from "vitest";
import { SITEVERIFY_URL, verifyTurnstile } from "./turnstile";

const reply = (body: unknown, status = 200) =>
  vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));

describe("verifyTurnstile", () => {
  it("posts the token, secret and client IP to siteverify", async () => {
    const fetchMock = reply({ success: true });
    expect(await verifyTurnstile("tok", "1.2.3.4", "secret", fetchMock)).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(SITEVERIFY_URL);
    const body = new URLSearchParams(String(init?.body));
    expect(Object.fromEntries(body)).toEqual({
      secret: "secret",
      response: "tok",
      remoteip: "1.2.3.4",
    });
  });

  it("fails closed on rejections, bad input and outages", async () => {
    expect(await verifyTurnstile("tok", "ip", "s", reply({ success: false }))).toBe(false);
    expect(await verifyTurnstile("tok", "ip", "s", reply({ success: true }, 500))).toBe(false);
    expect(await verifyTurnstile("tok", "ip", "s", reply("nope"))).toBe(false);
    const offline = vi.fn<typeof fetch>(async () => Promise.reject(new TypeError("offline")));
    expect(await verifyTurnstile("tok", "ip", "s", offline)).toBe(false);
    const neverCalled = reply({ success: true });
    expect(await verifyTurnstile("", "ip", "s", neverCalled)).toBe(false);
    expect(await verifyTurnstile("x".repeat(3000), "ip", "s", neverCalled)).toBe(false);
    expect(neverCalled).not.toHaveBeenCalled();
  });
});
