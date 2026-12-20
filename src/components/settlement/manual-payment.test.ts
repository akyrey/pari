import { describe, expect, it } from "vitest";
import { defaultParties, keepLiveParties, readManualPayment } from "./manual-payment";

const families = [{ id: "a" }, { id: "b" }, { id: "c" }];

describe("defaultParties", () => {
  it("starts from 'someone paid me': another family to the current one", () => {
    expect(defaultParties(families, "b")).toEqual({ fromId: "a", toId: "b" });
  });

  it("falls back to the first two families when nobody is picked", () => {
    expect(defaultParties(families, null)).toEqual({ fromId: "b", toId: "a" });
  });
});

describe("keepLiveParties", () => {
  it("keeps a valid selection", () => {
    expect(keepLiveParties({ fromId: "c", toId: "a" }, families, "b")).toEqual({
      fromId: "c",
      toId: "a",
    });
  });

  it("replaces a family that was removed meanwhile with the default", () => {
    expect(keepLiveParties({ fromId: "gone", toId: "c" }, families, "b")).toEqual({
      fromId: "a",
      toId: "c",
    });
  });
});

describe("readManualPayment", () => {
  it("parses an Italian amount into a payment input", () => {
    expect(readManualPayment({ fromId: "a", toId: "b", amount: "12,50" })).toEqual({
      ok: true,
      input: { fromParticipantId: "a", toParticipantId: "b", amountCents: 1250 },
    });
  });

  it("rejects a payment to the same family", () => {
    expect(readManualPayment({ fromId: "a", toId: "a", amount: "5" })).toEqual({
      ok: false,
      error: "same_family",
    });
  });

  it("rejects empty, zero or unreadable amounts", () => {
    for (const amount of ["", "0", "abc", "-3"]) {
      expect(readManualPayment({ fromId: "a", toId: "b", amount })).toEqual({
        ok: false,
        error: "amount",
      });
    }
  });
});
