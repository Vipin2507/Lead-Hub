import { describe, expect, it } from "vitest";
import {
  companyDomain,
  normalizeCompany,
  normalizeEmail,
  normalizeUrl,
  parseEmployeeCount,
} from "./normalize";

describe("lead normalization", () => {
  it("lowercases email and strips company suffixes", () => {
    expect(normalizeEmail("  Ada@Example.COM ")).toBe("ada@example.com");
    expect(normalizeCompany("Optivexa Pvt. Ltd.")).toBe("optivexa");
  });

  it("normalizes urls and ignores free email domains", () => {
    expect(normalizeUrl("https://www.LinkedIn.com/in/Ada/")).toBe("linkedin.com/in/ada");
    expect(companyDomain("https://www.optivexa.com/about", "ada@gmail.com")).toBe("optivexa.com");
    expect(companyDomain(null, "ada@gmail.com")).toBeNull();
    expect(companyDomain(null, "ada@optivexa.com")).toBe("optivexa.com");
  });

  it("keeps employee ranges parseable", () => {
    expect(parseEmployeeCount("51-200")).toEqual({ min: 51, max: 200 });
    expect(parseEmployeeCount("500+")).toEqual({ min: 500, max: null });
    expect(parseEmployeeCount("12")).toEqual({ min: 12, max: 12 });
  });
});
