import { describe, expect, it } from "vitest";
import { operatorsFor, parseFilterDocument } from "../schemas/filter";


describe("filter documents", () => {
  it("parses an empty query as an empty document", () => {
    expect(parseFilterDocument(undefined)).toEqual({ combinator: "AND", groups: [] });
  });

  it("keeps AND and OR groups from the URL", () => {
    const document = parseFilterDocument(
      JSON.stringify({
        combinator: "OR",
        groups: [
          {
            combinator: "AND",
            rules: [{ field: "status", op: "is", value: "NEW" }],
          },
        ],
      }),
    );
    expect(document.combinator).toBe("OR");
    expect(document.groups[0]?.rules[0]?.field).toBe("status");
  });

  it("exposes type-aware operators", () => {
    expect(operatorsFor("companyName")).toContain("starts_with");
    expect(operatorsFor("createdAt")).toContain("last_7");
    expect(operatorsFor("timesContacted")).toContain("between");
    expect(operatorsFor("duplicate")).toEqual(["is"]);
  });
});
