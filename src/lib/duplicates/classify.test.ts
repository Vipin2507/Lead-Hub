import { describe, expect, it } from "vitest";
import { classifyPair, trigramSimilarity } from "./classify";

const base = {
  normalizedEmail: "ada@acme.test",
  pocLinkedin: "linkedin.com/in/ada",
  companyDomain: "acme.test",
  normalizedCompany: "acme",
  firstName: "Ada",
  lastName: "Lovelace",
};

describe("duplicate classification", () => {
  it("treats a shared email or LinkedIn as exact", () => {
    expect(classifyPair(base, { ...base, normalizedEmail: "ada@acme.test", pocLinkedin: null })).toBe("exact");
    expect(
      classifyPair(base, {
        ...base,
        normalizedEmail: "other@acme.test",
        pocLinkedin: "linkedin.com/in/ada",
      }),
    ).toBe("exact");
  });

  it("treats the same domain and person as probable", () => {
    expect(
      classifyPair(base, {
        ...base,
        normalizedEmail: "ada.work@acme.test",
        pocLinkedin: null,
      }),
    ).toBe("probable");
  });

  it("treats close company and person names as possible", () => {
    expect(trigramSimilarity("northwind", "northwind")).toBe(1);
    expect(
      classifyPair(
        { ...base, companyDomain: "northwind.test", normalizedCompany: "northwind analytics" },
        {
          ...base,
          normalizedEmail: "ada@other.test",
          pocLinkedin: null,
          companyDomain: "other.test",
          normalizedCompany: "northwind analytic",
        },
      ),
    ).toBe("possible");
  });

  it("treats the same domain and a different person as same company", () => {
    expect(
      classifyPair(base, {
        ...base,
        normalizedEmail: "alan@acme.test",
        pocLinkedin: null,
        firstName: "Alan",
        lastName: "Turing",
      }),
    ).toBe("same-company");
  });
});
