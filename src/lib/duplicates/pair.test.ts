import { describe, expect, it } from "vitest";
import { isMergeable, orderedPair, pairKey } from "./pair";

describe("duplicate pairs", () => {
  it("orders ids so a pair has one key", () => {
    expect(orderedPair("b", "a")).toEqual({ leadLowId: "a", leadHighId: "b" });
    expect(pairKey("b", "a")).toBe(pairKey("a", "b"));
  });

  it("treats same-company matches as information only", () => {
    expect(isMergeable("exact")).toBe(true);
    expect(isMergeable("same-company")).toBe(false);
  });
});
