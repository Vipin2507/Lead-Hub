"use client";

import { useVirtualizer } from "@tanstack/react-virtual";
import {
  createColumnHelper,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { tokenRows, type TokenRow } from "@/lib/tokens";

const features = tableFeatures({});
const helper = createColumnHelper<typeof features, TokenRow>();

const columns = helper.columns([
  helper.accessor("family", { header: "Family" }),
  helper.accessor("step", { header: "Step" }),
  helper.accessor("hex", {
    header: "Hex",
    cell: (info) => <span className="font-mono text-dense">{info.getValue()}</span>,
  }),
  helper.accessor("source", { header: "Source" }),
  helper.display({
    id: "swatch",
    header: "Swatch",
    cell: (info) => (
      <span
        className="inline-block size-5 rounded-control border border-border"
        style={{ backgroundColor: info.row.original.hex }}
        aria-hidden="true"
      />
    ),
  }),
]);

export function TokenTable() {
  const [query, setQuery] = useState("");
  const data = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) {
      return tokenRows;
    }
    return tokenRows.filter((row) =>
      `${row.family} ${row.step} ${row.hex} ${row.source}`.toLowerCase().includes(needle),
    );
  }, [query]);

  const table = useTable({
    features,
    columns,
    data,
    getRowId: (row) => row.id,
  });
  const scrollRef = useRef<HTMLDivElement>(null);
  const rows = table.getRowModel().rows;
  // TanStack Virtual returns functions the React compiler cannot memoize.
  // eslint-disable-next-line react-hooks/incompatible-library -- library boundary
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 40,
    overscan: 8,
    getItemKey: (index) => rows[index]?.id ?? index,
  });

  return (
    <div className="flex flex-col gap-phi-13">
      <label className="flex flex-col gap-phi-8 text-dense text-text-muted">
        Filter tokens
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Family, step, or hex"
          aria-label="Filter tokens"
        />
      </label>
      <div className="overflow-hidden rounded-control border border-border">
        <div className="bg-surface-hover text-dense text-text-muted">
          {table.getHeaderGroups().map((group) => (
            <div key={group.id} className="grid grid-cols-5 px-phi-13">
              {group.headers.map((header) => (
                <div key={header.id} className="py-phi-8 font-medium">
                  {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                </div>
              ))}
            </div>
          ))}
        </div>
        <div ref={scrollRef} className="h-64 overflow-auto">
          <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
            {virtualizer.getVirtualItems().map((item) => {
              const row = rows[item.index];
              if (!row) {
                return null;
              }
              return (
                <div
                  key={row.id}
                  data-index={item.index}
                  ref={virtualizer.measureElement}
                  className="absolute left-0 grid w-full grid-cols-5 items-center border-t border-border px-phi-13"
                  style={{ transform: `translateY(${item.start}px)` }}
                >
                  {row.getAllCells().map((cell) => (
                    <div key={cell.id} className="py-phi-8">
                      <table.FlexRender cell={cell} />
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <p className="text-dense text-text-muted">
        {rows.length} tokens. Rows virtualize inside the scroll area.
      </p>
    </div>
  );
}
