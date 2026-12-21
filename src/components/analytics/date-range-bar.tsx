"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function DateRangeBar({
  from,
  to,
  onChange,
}: {
  from: string;
  to: string;
  onChange: (next: { from: string; to: string }) => void;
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
      <label className="flex flex-col gap-phi-4 text-dense">
        From
        <Input type="date" name="from" defaultValue={from} key={from} />
      </label>
      <label className="flex flex-col gap-phi-4 text-dense">
        To
        <Input type="date" name="to" defaultValue={to} key={to} />
      </label>
      <Button type="submit" variant="secondary">
        Apply range
      </Button>
    </form>
  );
}
