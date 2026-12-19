import { describe, expect, it } from "vitest";
import {
  buildInput,
  draftFromRecord,
  draftTotalCents,
  emptyDraft,
  mapServerErrors,
  newItem,
  previewShares,
  type ExpenseDraft,
} from "./draft";

const R = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const families = [
  { id: R, name: "Rossi", weight: 4, sortOrder: 0, satispayId: null },
  { id: B, name: "Bianchi", weight: 2, sortOrder: 1, satispayId: null },
];

const base = (overrides: Partial<ExpenseDraft> = {}): ExpenseDraft => ({
  ...emptyDraft(families, R, "2026-12-14"),
  title: "Cena",
  ...overrides,
});

describe("emptyDraft", () => {
  it("defaults to an equal split among everyone, paid in full by me", () => {
    const draft = emptyDraft(families, R, "2026-12-14");
    expect(draft).toMatchObject({
      splitMode: "equal",
      basis: "per_family",
      included: [R, B],
      date: "2026-12-14",
    });
    expect(draft.payers).toEqual([{ participantId: R, amount: "" }]);
  });

  it("leaves payers empty when the visitor has no family", () => {
    expect(emptyDraft(families, null, "2026-12-14").payers).toEqual([]);
  });
});

describe("buildInput", () => {
  it("lets a single payer pay the whole total implicitly", () => {
    const result = buildInput(base({ total: "60,00" }));
    expect(result).toEqual({
      ok: true,
      input: {
        title: "Cena",
        date: "2026-12-14",
        splitMode: "equal",
        totalCents: 6000,
        basis: "per_family",
        included: [R, B],
        payers: [{ participantId: R, amountCents: 6000 }],
      },
    });
  });

  it("requires amounts for multiple payers", () => {
    const result = buildInput(
      base({
        total: "60",
        payers: [
          { participantId: R, amount: "40" },
          { participantId: B, amount: "" },
        ],
      }),
    );
    expect(result).toEqual({ ok: false, errors: { [`payer.${B}`]: "invalid_amount" } });
  });

  it("builds exact shares, skipping empty amounts", () => {
    const result = buildInput(
      base({ splitMode: "exact", total: "10", exact: { [R]: "7,50", [B]: "" } }),
    );
    expect(result.ok && result.input).toMatchObject({
      splitMode: "exact",
      totalCents: 1000,
      shares: [{ participantId: R, amountCents: 750 }],
    });
  });

  it("builds itemized input with a derived total for the single payer", () => {
    const result = buildInput(
      base({
        splitMode: "itemized",
        items: [{ ...newItem([R]), label: "Pizza", quantity: "2", unitPrice: "8" }],
        extras: [{ key: "x", label: "Sconto", amount: "-1", distribution: "proportional" }],
      }),
    );
    expect(result.ok && result.input).toMatchObject({
      splitMode: "itemized",
      items: [{ label: "Pizza", quantity: 2, unitPriceCents: 800, assignees: [R] }],
      extras: [{ label: "Sconto", amountCents: -100, distribution: "proportional" }],
      payers: [{ participantId: R, amountCents: 1500 }],
    });
  });

  it("reports field errors for bad numbers", () => {
    const result = buildInput(
      base({
        splitMode: "itemized",
        items: [{ ...newItem([R]), label: "", quantity: "0", unitPrice: "abc" }],
      }),
    );
    expect(result.ok).toBe(false);
    expect(!result.ok && Object.keys(result.errors).sort()).toEqual([
      "item.0.label",
      "item.0.quantity",
      "item.0.unitPrice",
    ]);
  });

  it("requires a title", () => {
    expect(buildInput(base({ title: "  ", total: "5" }))).toEqual({
      ok: false,
      errors: { title: "required" },
    });
  });

  it("requires a positive total and a payer", () => {
    expect(buildInput(base({ total: "" }))).toEqual({
      ok: false,
      errors: { total: "invalid_amount" },
    });
    expect(buildInput(base({ total: "5", payers: [] }))).toEqual({
      ok: false,
      errors: { payers: "payers_required" },
    });
  });
});

describe("draftTotalCents", () => {
  it("parses the typed total or derives the itemized one", () => {
    expect(draftTotalCents(base({ total: "12,5" }))).toBe(1250);
    expect(draftTotalCents(base({ total: "x" }))).toBeNull();
    expect(
      draftTotalCents(
        base({
          splitMode: "itemized",
          items: [{ ...newItem([R]), quantity: "3", unitPrice: "2" }],
        }),
      ),
    ).toBe(600);
  });
});

describe("previewShares", () => {
  it("computes live shares with the engine", () => {
    expect(previewShares(base({ total: "60", basis: "per_head" }), families)).toEqual({
      shares: new Map([
        [R, 4000],
        [B, 2000],
      ]),
    });
  });

  it("returns the engine error code for an invalid draft", () => {
    expect(
      previewShares(base({ splitMode: "exact", total: "10", exact: { [R]: "3" } }), families),
    ).toEqual({
      error: "exact_mismatch",
      details: { differenceCents: 700 },
    });
  });

  it("returns nothing while the total is missing", () => {
    expect(previewShares(base({ total: "" }), families)).toEqual({});
  });
});

describe("draftFromRecord", () => {
  it("round-trips an itemized expense into editable strings", () => {
    const draft = draftFromRecord(
      {
        id: "e",
        title: "Pizza",
        totalCents: 1700,
        payers: [{ participantId: B, amountCents: 1700 }],
        splitMode: "itemized",
        items: [{ id: "i", label: "Diavola", quantity: 2, unitPriceCents: 750, assignees: [R] }],
        extras: [{ id: "x", label: "Coperto", amountCents: 200, distribution: "equal" }],
      },
      "2026-12-14",
      families,
    );
    expect(draft).toMatchObject({
      title: "Pizza",
      splitMode: "itemized",
      payers: [{ participantId: B, amount: "17,00" }],
      items: [{ label: "Diavola", quantity: "2", unitPrice: "7,50", assignees: [R] }],
      extras: [{ label: "Coperto", amount: "2,00", distribution: "equal" }],
    });
    const rebuilt = buildInput(draft);
    expect(rebuilt.ok && rebuilt.input.payers).toEqual([{ participantId: B, amountCents: 1700 }]);
  });
});

describe("strict quantities", () => {
  it.each(["0x10", "1e2", "2.0", " ", "1001"])("rejects %j", (quantity) => {
    const draft = base({
      splitMode: "itemized",
      items: [{ ...newItem([R]), label: "x", unitPrice: "1", quantity }],
    });
    const result = buildInput(draft);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors["item.0.quantity"]).toBe("invalid_item");
  });
});

describe("mapServerErrors", () => {
  it("translates server input paths into draft field keys", () => {
    const draft = base({
      payers: [
        { participantId: R, amount: "10" },
        { participantId: B, amount: "20" },
      ],
    });
    const exactDraft = { ...draft, exact: { [R]: "1", [B]: "2" } };
    expect(
      mapServerErrors(
        {
          title: "too_long",
          totalCents: "Too big: expected number to be <=1000000000",
          "items.2.unitPriceCents": "invalid_amount",
          "items.0.label": "required",
          "items.1.quantity": "Invalid input",
          "items.0.assignees": "item_unassigned",
          "extras.1.amountCents": "invalid_amount",
          "extras.0.label": "required",
          "payers.1.amountCents": "invalid_amount",
          "shares.0.amountCents": "invalid_amount",
          weird: "required",
        },
        exactDraft,
      ),
    ).toEqual({
      title: "too_long",
      total: "invalid_input",
      "item.2.unitPrice": "invalid_amount",
      "item.0.label": "required",
      "item.1.quantity": "invalid_input",
      "item.0.assignees": "item_unassigned",
      "extra.1.amount": "invalid_amount",
      "extra.0.label": "required",
      [`payer.${B}`]: "invalid_amount",
      [`exact.${R}`]: "invalid_amount",
    });
  });

  it("returns an empty map without field errors", () => {
    expect(mapServerErrors(undefined, base())).toEqual({});
  });
});
