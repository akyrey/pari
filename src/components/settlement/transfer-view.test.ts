import { describe, expect, it } from "vitest";
import { toTransferViews } from "./transfer-view";

const R = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const V = "00000000-0000-4000-8000-00000000000c";
const families = [
  { id: R, name: "Rossi", weight: 4, sortOrder: 0, satispayId: "S6Y-CON--ROSSI1" },
  { id: B, name: "Bianchi", weight: 2, sortOrder: 1, satispayId: null },
  { id: V, name: "Verdi", weight: 1, sortOrder: 2, satispayId: null },
];
const event = { name: "Cena da Mario", date: "2026-12-14" };
const plan = [
  { fromParticipantId: B, toParticipantId: R, amountCents: 4250 },
  { fromParticipantId: R, toParticipantId: V, amountCents: 1000 },
];

describe("toTransferViews", () => {
  it("builds the Satispay link and a debtor message for the payer", () => {
    const [first] = toTransferViews(plan, families, B, event, "it");
    expect(first).toMatchObject({
      key: `${B}->${R}`,
      from: { id: B, name: "Bianchi" },
      to: { id: R, name: "Rossi" },
      amountCents: 4250,
      role: "payer",
      payLink:
        "https://www.satispay.com/app/match/link/user/S6Y-CON--ROSSI1?amount=4250&currency=EUR",
    });
    expect(first?.message).toBe(
      "Ciao! Per «Cena da Mario» (14/12) ti devo 42,50\u00a0€ → https://www.satispay.com/app/match/link/user/S6Y-CON--ROSSI1?amount=4250&currency=EUR",
    );
  });

  it("writes the message as a reminder for the payee", () => {
    const [first] = toTransferViews(plan, families, R, event, "en");
    expect(first?.role).toBe("payee");
    expect(first?.message).toMatch(
      /^Hi! For “Cena da Mario” \(14\/12\) you owe me €42\.50 → https/,
    );
  });

  it("has no link when the recipient has no Satispay ID, and marks bystanders", () => {
    const [, second] = toTransferViews(plan, families, B, event, "it");
    expect(second).toMatchObject({ role: "other", payLink: null });
    expect(second?.message).not.toContain("→");
  });

  it("skips transfers involving unknown families", () => {
    const views = toTransferViews(
      [{ fromParticipantId: "x", toParticipantId: R, amountCents: 1 }],
      families,
      null,
      event,
      "it",
    );
    expect(views).toEqual([]);
  });

  it("treats a malformed stored Satispay ID as missing instead of crashing", () => {
    const broken = families.map((f) => (f.id === R ? { ...f, satispayId: "bad id!" } : f));
    const [first] = toTransferViews(plan, broken, B, event, "it");
    expect(first?.payLink).toBeNull();
  });
});
