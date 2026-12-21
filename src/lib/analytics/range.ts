export type DateRange = {
  from: Date;
  to: Date;
  fromKey: string;
  toKey: string;
};

function startOfDay(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

function endOfDay(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate(), 23, 59, 59, 999);
}

function parseDay(value: string | undefined): Date | null {
  if (!value) {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) {
    return null;
  }
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function toKey(value: Date): string {
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${value.getFullYear()}-${month}-${day}`;
}

export function parseDateRange(fromRaw?: string, toRaw?: string, now = new Date()): DateRange {
  const today = startOfDay(now);
  const defaultFrom = new Date(today);
  defaultFrom.setDate(defaultFrom.getDate() - 29);
  const from = startOfDay(parseDay(fromRaw) ?? defaultFrom);
  const to = endOfDay(parseDay(toRaw) ?? today);
  if (from > to) {
    return { from: startOfDay(to), to: endOfDay(from), fromKey: toKey(to), toKey: toKey(from) };
  }
  return { from, to, fromKey: toKey(from), toKey: toKey(to) };
}

export function rate(numerator: number, denominator: number): number {
  if (denominator <= 0) {
    return 0;
  }
  return numerator / denominator;
}

export function eachDay(range: DateRange): string[] {
  const days: string[] = [];
  const cursor = startOfDay(range.from);
  const last = startOfDay(range.to);
  while (cursor <= last) {
    days.push(toKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}
