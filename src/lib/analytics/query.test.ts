import { describe, expect, it } from "vitest";
import { analyticsQueryString, isAnalyticsUsage, unknownIndustry } from "./query";
import { analyticsQuerySchema } from "../schemas/analytics";

describe("analytics query", () => {
  it("accepts status, industry, and usage filters", () => {
    const parsed = analyticsQuerySchema.parse({
      from: "2026-11-28",
      to: "2026-12-27",
      status: "NEW",
      industry: unknownIndustry,
      usage: "unused",
    });
    expect(parsed.status).toBe("NEW");
    expect(parsed.industry).toBe(unknownIndustry);
    expect(parsed.usage).toBe("unused");
  });

  it("rejects an unknown usage value", () => {
    expect(analyticsQuerySchema.safeParse({ usage: "all" }).success).toBe(false);
    expect(isAnalyticsUsage("unused")).toBe(true);
  });

  it("keeps dashboard filters in the query string", () => {
    const params = new URLSearchParams("from=2026-12-01&status=NEW&usage=unused&page=2");
    expect(analyticsQueryString(params)).toBe("?from=2026-12-01&status=NEW&usage=unused");
  });
});
