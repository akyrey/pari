import { describe, expect, it } from "vitest";
import { familyFieldErrors, toFamilyInput } from "./family-input";
import { profileToDraft, EMPTY_FAMILY } from "./family-fields";

describe("family form helpers", () => {
  it("maps a draft to action input", () => {
    expect(toFamilyInput({ name: "Rossi", weight: "2,5", satispayLink: "" })).toEqual({
      name: "Rossi",
      weight: "2,5",
      satispayLink: "",
    });
  });

  it("translates prefixed field errors", () => {
    const errors = familyFieldErrors(
      { "family.name": "required", "family.weight": "weight_step" },
      (c) => `t:${c}`,
      "family.",
    );
    expect(errors).toEqual({
      name: "t:required",
      weight: "t:weight_step",
      satispayLink: undefined,
    });
    expect(familyFieldErrors(undefined, (c) => c)).toEqual({
      name: undefined,
      weight: undefined,
      satispayLink: undefined,
    });
  });

  it("builds a draft from the local profile", () => {
    expect(profileToDraft(null)).toBe(EMPTY_FAMILY);
    expect(profileToDraft({ name: "Verdi", weight: 3 })).toEqual({
      name: "Verdi",
      weight: "3",
      satispayLink: "",
    });
  });
});
