import { describe, expect, it } from "vitest";
import { restorableEntryIds } from "./restorable";

const entry = (id: string, action: string, entityId: string, entityType = "expense") => ({
  id,
  action,
  entityId,
  entityType,
});

describe("restorableEntryIds", () => {
  it("offers Restore only on the newest delete of each still-deleted expense", () => {
    // Newest first, as the activity list is shown.
    const entries = [
      entry("5", "delete", "a"),
      entry("4", "restore", "a"),
      entry("3", "delete", "a"),
      entry("2", "delete", "b"),
      entry("1", "delete", "p", "participant"),
    ];
    expect(restorableEntryIds(entries, new Set(["a"]))).toEqual(new Set(["5"]));
    expect(restorableEntryIds(entries, new Set(["a", "b"]))).toEqual(new Set(["5", "2"]));
    expect(restorableEntryIds(entries, new Set())).toEqual(new Set());
  });
});
