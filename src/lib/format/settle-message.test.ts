import { describe, expect, it } from "vitest";
import { buildSettleMessage } from "./settle-message";

const base = { eventName: "Cena da Mario", eventDate: "2026-12-14", amountCents: 4250 };

describe("buildSettleMessage", () => {
  it("writes the Italian 'I owe you' message with a link", () => {
    expect(
      buildSettleMessage({
        ...base,
        locale: "it",
        direction: "i_owe",
        link: "https://example.test/pay",
      }).replace(/\u00a0/g, " "),
    ).toBe("Ciao! Per «Cena da Mario» (14/12) ti devo 42,50 € → https://example.test/pay");
  });

  it("writes the Italian 'you owe me' message without a link", () => {
    expect(
      buildSettleMessage({ ...base, locale: "it", direction: "you_owe" }).replace(/\u00a0/g, " "),
    ).toBe("Ciao! Per «Cena da Mario» (14/12) mi devi 42,50 €");
  });

  it("writes English messages", () => {
    expect(buildSettleMessage({ ...base, locale: "en", direction: "i_owe" })).toBe(
      "Hi! For “Cena da Mario” (14/12) I owe you €42.50",
    );
    expect(
      buildSettleMessage({ ...base, locale: "en", direction: "you_owe", link: "https://x.test" }),
    ).toBe("Hi! For “Cena da Mario” (14/12) you owe me €42.50 → https://x.test");
  });
});
