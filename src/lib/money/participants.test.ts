import { describe, expect, it } from "vitest";
import { orderParticipants } from "./participants";

const p = (id: string, sortOrder: number) => ({ id, name: id, weight: 1, sortOrder });

describe("orderParticipants", () => {
  it("orders by sortOrder, then id, without mutating the input", () => {
    const input = [p("b", 1), p("c", 0), p("a", 1), p("a", 1)];
    expect(orderParticipants(input).map((x) => `${x.id}${x.sortOrder}`)).toEqual([
      "c0",
      "a1",
      "a1",
      "b1",
    ]);
    expect(input[0]!.id).toBe("b");
  });

  it("keeps identical keys stable", () => {
    expect(orderParticipants([p("a", 0), p("a", 0)])).toHaveLength(2);
  });
});
