"use client";

import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";

function dayKey(value: Date): string {
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${value.getFullYear()}-${month}-${day}`;
}

function rangeForPreset(preset: "7d" | "30d" | "month"): { from: string; to: string } {
  const today = new Date();
  const to = dayKey(today);
  if (preset === "month") {
    return { from: dayKey(new Date(today.getFullYear(), today.getMonth(), 1)), to };
  }
  const from = new Date(today);
  from.setDate(from.getDate() - (preset === "7d" ? 6 : 29));
  return { from: dayKey(from), to };
}

export function DateRangeBar({
  from,
  to,
  onChange,
  compact = false,
}: {
  from: string;
  to: string;
  onChange: (next: { from: string; to: string }) => void;
  compact?: boolean;
}) {
  return (
    <form
      className="flex flex-wrap items-end gap-phi-8"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        onChange({
          from: String(data.get("from") ?? from),
          to: String(data.get("to") ?? to),
        });
      }}
    >
      {compact ? (
        <div className="flex flex-wrap gap-phi-4">
          {(
            [
              ["7d", "7 days"],
              ["30d", "30 days"],
              ["month", "This month"],
            ] as const
          ).map(([preset, label]) => (
            <Button
              key={preset}
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => onChange(rangeForPreset(preset))}
            >
              {label}
            </Button>
          ))}
        </div>
      ) : null}
      <label className="flex flex-col gap-phi-4 text-dense">
        From
        <DatePicker name="from" defaultValue={from} key={from} compact={compact} aria-label="From" placeholder="From" />
      </label>
      <label className="flex flex-col gap-phi-4 text-dense">
        To
        <DatePicker name="to" defaultValue={to} key={to} compact={compact} aria-label="To" placeholder="To" />
      </label>
      <Button type="submit" variant="secondary" size={compact ? "sm" : "md"}>
        Apply range
      </Button>
    </form>
  );
}
