export const weekdayLabels = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;

export const monthLabels = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export type CalendarDay = {
  key: string;
  day: number;
  inMonth: boolean;
};

export function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function toDayKey(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

export function todayKey(now = new Date()): string {
  return toDayKey(now.getFullYear(), now.getMonth(), now.getDate());
}

export function parseDayKey(value: string): { year: number; monthIndex: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, monthIndex, day);
  if (date.getFullYear() !== year || date.getMonth() !== monthIndex || date.getDate() !== day) {
    return null;
  }
  return { year, monthIndex, day };
}

export function formatDayLabel(value: string): string {
  const parsed = parseDayKey(value);
  if (!parsed) {
    return "";
  }
  return new Date(parsed.year, parsed.monthIndex, parsed.day).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function shiftMonth(year: number, monthIndex: number, delta: number): { year: number; monthIndex: number } {
  const date = new Date(year, monthIndex + delta, 1);
  return { year: date.getFullYear(), monthIndex: date.getMonth() };
}

export function calendarDays(year: number, monthIndex: number): CalendarDay[] {
  const first = new Date(year, monthIndex, 1);
  const startOffset = first.getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const previousMonthDays = new Date(year, monthIndex, 0).getDate();
  const cells: CalendarDay[] = [];

  for (let index = 0; index < 42; index += 1) {
    const dayNumber = index - startOffset + 1;
    if (dayNumber < 1) {
      const day = previousMonthDays + dayNumber;
      const previous = shiftMonth(year, monthIndex, -1);
      cells.push({
        key: toDayKey(previous.year, previous.monthIndex, day),
        day,
        inMonth: false,
      });
      continue;
    }
    if (dayNumber > daysInMonth) {
      const day = dayNumber - daysInMonth;
      const next = shiftMonth(year, monthIndex, 1);
      cells.push({
        key: toDayKey(next.year, next.monthIndex, day),
        day,
        inMonth: false,
      });
      continue;
    }
    cells.push({
      key: toDayKey(year, monthIndex, dayNumber),
      day: dayNumber,
      inMonth: true,
    });
  }

  return cells;
}

export function yearOptions(centerYear: number): number[] {
  const start = centerYear - 15;
  return Array.from({ length: 31 }, (_, index) => start + index);
}
