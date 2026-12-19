// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  forgetEvent,
  getIdentity,
  getMyEvents,
  getProfile,
  profileSnapshot,
  rememberEvent,
  setIdentity,
  setProfile,
  subscribeProfile,
} from "./storage";

const P1 = "00000000-0000-4000-8000-000000000001";

beforeEach(() => localStorage.clear());

describe("local profile", () => {
  it("notifies subscribers when the profile is saved here or in another tab", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeProfile(listener);
    const before = profileSnapshot();
    setProfile({ name: "Rossi", weight: 4 });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(profileSnapshot()).not.toBe(before);
    expect(profileSnapshot()).toBe(profileSnapshot());

    window.dispatchEvent(new StorageEvent("storage", { key: "pari:profile" }));
    window.dispatchEvent(new StorageEvent("storage", { key: "pari:events" }));
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    setProfile({ name: "Verdi", weight: 2 });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("round-trips the profile", () => {
    expect(getProfile()).toBeNull();
    setProfile({
      name: "Rossi",
      weight: 4,
      satispayLink: "https://web.satispay.com/download/qrcode/ABCD1234",
    });
    expect(getProfile()).toEqual({
      name: "Rossi",
      weight: 4,
      satispayLink: "https://web.satispay.com/download/qrcode/ABCD1234",
    });
  });

  it("ignores corrupted data", () => {
    localStorage.setItem("pari:profile", "{not json");
    expect(getProfile()).toBeNull();
    localStorage.setItem("pari:profile", JSON.stringify({ name: 5 }));
    expect(getProfile()).toBeNull();
  });
});

describe("my events", () => {
  it("keeps the most recently opened event first without duplicates", () => {
    rememberEvent({ token: "A".repeat(22), name: "Cena", date: "2026-12-14" });
    rememberEvent({ token: "B".repeat(22), name: "Gita", date: "2026-12-20" });
    rememberEvent({ token: "A".repeat(22), name: "Cena (rinominata)", date: "2026-12-14" });
    expect(getMyEvents().map((e) => e.name)).toEqual(["Cena (rinominata)", "Gita"]);
  });

  it("forgets an event", () => {
    rememberEvent({ token: "A".repeat(22), name: "Cena", date: "2026-12-14" });
    forgetEvent("A".repeat(22));
    expect(getMyEvents()).toEqual([]);
  });

  it("drops invalid entries", () => {
    localStorage.setItem(
      "pari:events",
      JSON.stringify([{ token: "bad" }, { token: "C".repeat(22), name: "Ok", date: "2026-01-01" }]),
    );
    expect(getMyEvents().map((e) => e.name)).toEqual(["Ok"]);
  });
});

describe("identity per event", () => {
  it("stores which family the visitor is, per event", () => {
    setIdentity("event-1", P1);
    expect(getIdentity("event-1")).toBe(P1);
    expect(getIdentity("event-2")).toBeNull();
    setIdentity("event-1", null);
    expect(getIdentity("event-1")).toBeNull();
  });
});

describe("unavailable storage", () => {
  it("degrades to defaults when localStorage throws", () => {
    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const setSpy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(getProfile()).toBeNull();
    expect(getMyEvents()).toEqual([]);
    expect(() => setIdentity("e", "p")).not.toThrow();
    spy.mockRestore();
    setSpy.mockRestore();
  });
});
