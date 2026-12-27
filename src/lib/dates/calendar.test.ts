import { describe, expect, it } from "vitest";
import { calendarDays, formatDayLabel, parseDayKey, todayKey } from "./calendar";

describe("calendar helpers", () => {
  it("parses a real day key and rejects impossible dates", () => {
    expect(parseDayKey("2026-12-27")).toEqual({ year: 2026, monthIndex: 11, day: 27 });
    expect(parseDayKey("2026-02-31")).toBeNull();
    expect(parseDayKey("27-12-2026")).toBeNull();
  });

  it("builds a Sunday-first grid with adjacent month days", () => {
    const days = calendarDays(2025, 0);
    expect(days).toHaveLength(42);
    expect(days[0]).toEqual({ key: "2024-12-29", day: 29, inMonth: false });
    expect(days[3]).toEqual({ key: "2025-01-01", day: 1, inMonth: true });
    expect(days[33]).toEqual({ key: "2025-01-31", day: 31, inMonth: true });
    expect(days[34]).toEqual({ key: "2025-02-01", day: 1, inMonth: false });
  });

  it("formats a stored day for the trigger label", () => {
    expect(formatDayLabel("2026-12-27")).toBe("27 Dec 2026");
    expect(todayKey(new Date(2026, 11, 27))).toBe("2026-12-27");
  });
});
