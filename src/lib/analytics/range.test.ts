import { describe, expect, it } from "vitest";
import { parseDateRange, rate } from "./range";

describe("analytics range", () => {
  it("defaults to the last 30 days", () => {
    const range = parseDateRange(undefined, undefined, new Date(2026, 11, 21));
    expect(range.fromKey).toBe("2026-11-22");
    expect(range.toKey).toBe("2026-12-21");
  });

  it("defines reply rate as replied divided by contacted", () => {
    expect(rate(2, 8)).toBe(0.25);
    expect(rate(1, 0)).toBe(0);
  });
});
