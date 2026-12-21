import { describe, expect, it } from "vitest";
import { findPossiblePairs } from "./possible";

describe("possible duplicate pairs", () => {
  it("finds close company and person names", () => {
    const pairs = findPossiblePairs([
      { id: "a", normalizedCompany: "northwind analytics", firstName: "Ada", lastName: "Lovelace" },
      { id: "b", normalizedCompany: "northwind analytic", firstName: "Ada", lastName: "Lovelace" },
      { id: "c", normalizedCompany: "other firm", firstName: "Grace", lastName: "Hopper" },
    ]);
    expect(pairs).toEqual([{ leftId: "a", rightId: "b" }]);
  });
});
