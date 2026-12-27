"use client";

import { ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Select } from "@/components/ui/select";
import {
  analyticsUsageLabels,
  analyticsUsages,
  isAnalyticsUsage,
  isLeadStatus,
  leadStatusLabels,
  unknownIndustry,
  type AnalyticsUsage,
} from "@/lib/analytics/query";
import { leadStatuses, type LeadStatus } from "@/lib/schemas/lead";
import { cn } from "@/lib/utils";

const storageKey = "leadhub-dashboard-filters";

export type DashboardFilterState = {
  from: string;
  to: string;
  ownerId: string;
  status: LeadStatus | "";
  industry: string;
  usage: AnalyticsUsage | "";
};

type FilterOption = { value: string; label: string };

function dayKey(value: Date): string {
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${value.getFullYear()}-${month}-${day}`;
}

export function rangeForPreset(preset: "today" | "7d" | "30d" | "month"): { from: string; to: string } {
  const today = new Date();
  const to = dayKey(today);
  if (preset === "today") {
    return { from: to, to };
  }
  if (preset === "month") {
    return { from: dayKey(new Date(today.getFullYear(), today.getMonth(), 1)), to };
  }
  const from = new Date(today);
  from.setDate(from.getDate() - (preset === "7d" ? 6 : 29));
  return { from: dayKey(from), to };
}

function subscribeFiltersOpen(onStoreChange: () => void): () => void {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener("leadhub-dashboard-filters", onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener("leadhub-dashboard-filters", onStoreChange);
  };
}

function readFiltersOpen(): boolean {
  return window.localStorage.getItem(storageKey) !== "collapsed";
}

function writeFiltersOpen(open: boolean): void {
  window.localStorage.setItem(storageKey, open ? "expanded" : "collapsed");
  window.dispatchEvent(new Event("leadhub-dashboard-filters"));
}

function useFiltersOpen(): boolean {
  return useSyncExternalStore(subscribeFiltersOpen, readFiltersOpen, () => true);
}

function formatRange(from: string, to: string): string {
  const fromDate = new Date(`${from}T00:00:00`);
  const toDate = new Date(`${to}T00:00:00`);
  const sameYear = fromDate.getFullYear() === toDate.getFullYear();
  const fromLabel = fromDate.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: sameYear ? undefined : "numeric",
  });
  const toLabel = toDate.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return `${fromLabel} – ${toLabel}`;
}

export function DashboardFilters({
  value,
  industries,
  executives,
  showExecutive,
  onChange,
  onClear,
}: {
  value: DashboardFilterState;
  industries: FilterOption[];
  executives: FilterOption[];
  showExecutive: boolean;
  onChange: (next: Partial<DashboardFilterState>) => void;
  onClear: () => void;
}) {
  const open = useFiltersOpen();
  const presets = [
    ["today", "Today"],
    ["7d", "7 days"],
    ["30d", "30 days"],
    ["month", "This month"],
  ] as const;
  const activePreset = presets.find(([preset]) => {
    const range = rangeForPreset(preset);
    return range.from === value.from && range.to === value.to;
  })?.[0];

  const chips: { key: string; label: string; clear: Partial<DashboardFilterState> }[] = [
    { key: "range", label: formatRange(value.from, value.to), clear: {} },
  ];
  if (showExecutive && value.ownerId) {
    const owner = executives.find((row) => row.value === value.ownerId);
    chips.push({
      key: "owner",
      label: owner?.label ?? "Executive",
      clear: { ownerId: "" },
    });
  }
  if (value.status) {
    chips.push({
      key: "status",
      label: leadStatusLabels[value.status],
      clear: { status: "" },
    });
  }
  if (value.industry) {
    const industry = industries.find((row) => row.value === value.industry);
    chips.push({
      key: "industry",
      label: industry?.label ?? (value.industry === unknownIndustry ? "Unknown" : value.industry),
      clear: { industry: "" },
    });
  }
  if (value.usage) {
    chips.push({
      key: "usage",
      label: analyticsUsageLabels[value.usage],
      clear: { usage: "" },
    });
  }

  const extraCount = chips.length - 1;

  return (
    <section
      data-testid="dashboard-filters"
      className="rounded-control border border-border bg-surface-raised shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-phi-8 px-phi-13 py-phi-8">
        <button
          type="button"
          data-testid="dashboard-filters-toggle"
          className="inline-flex items-center gap-phi-8 text-dense font-medium"
          aria-expanded={open}
          aria-controls="dashboard-filter-panel"
          onClick={() => writeFiltersOpen(!open)}
        >
          <SlidersHorizontal className="size-4 text-text-muted" aria-hidden="true" />
          Filters
          {extraCount > 0 ? (
            <span className="rounded-full bg-primary-50 px-phi-8 py-px text-[12px] text-primary-900 dark:bg-primary-950 dark:text-primary-500">
              {extraCount}
            </span>
          ) : null}
          <ChevronDown
            className={cn("size-4 text-text-muted transition-transform duration-[220ms] ease-out", open && "rotate-180")}
            aria-hidden="true"
          />
        </button>
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-phi-4">
          {chips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex max-w-full items-center gap-phi-4 rounded-full border border-border bg-surface px-phi-8 py-px text-[12px]"
            >
              <span className="truncate">{chip.label}</span>
              {chip.key === "range" ? null : (
                <button
                  type="button"
                  className="text-text-muted hover:text-text"
                  aria-label={`Remove ${chip.label} filter`}
                  onClick={() => onChange(chip.clear)}
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              )}
            </span>
          ))}
          {extraCount > 0 ? (
            <Button type="button" size="sm" variant="ghost" onClick={onClear}>
              Clear
            </Button>
          ) : null}
        </div>
      </div>

      {open ? (
        <div id="dashboard-filter-panel" className="border-t border-border px-phi-13 py-phi-13">
          <div className="flex flex-col gap-phi-13">
            <div className="flex flex-wrap gap-phi-4">
              {presets.map(([preset, label]) => (
                <Button
                  key={preset}
                  type="button"
                  size="sm"
                  variant={activePreset === preset ? "primary" : "secondary"}
                  onClick={() => onChange(rangeForPreset(preset))}
                >
                  {label}
                </Button>
              ))}
            </div>
            <div className="grid gap-phi-13 sm:grid-cols-2 xl:grid-cols-3">
              <label className="flex flex-col gap-phi-4 text-dense">
                From
                <DatePicker
                  value={value.from}
                  onChange={(from) => onChange({ from })}
                  aria-label="From"
                  placeholder="From"
                />
              </label>
              <label className="flex flex-col gap-phi-4 text-dense">
                To
                <DatePicker
                  value={value.to}
                  onChange={(to) => onChange({ to })}
                  aria-label="To"
                  placeholder="To"
                />
              </label>
              {showExecutive ? (
                <label className="flex flex-col gap-phi-4 text-dense">
                  Executive
                  <Select
                    aria-label="Executive"
                    value={value.ownerId}
                    onChange={(event) => onChange({ ownerId: event.target.value })}
                  >
                    <option value="">Whole team</option>
                    {executives.map((row) => (
                      <option key={row.value} value={row.value}>
                        {row.label}
                      </option>
                    ))}
                  </Select>
                </label>
              ) : null}
              <label className="flex flex-col gap-phi-4 text-dense">
                Status
                <Select
                  aria-label="Status"
                  value={value.status}
                  onChange={(event) => {
                    const next = event.target.value;
                    onChange({ status: isLeadStatus(next) ? next : "" });
                  }}
                >
                  <option value="">All statuses</option>
                  {leadStatuses.map((status) => (
                    <option key={status} value={status}>
                      {leadStatusLabels[status]}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="flex flex-col gap-phi-4 text-dense">
                Industry
                <Select
                  aria-label="Industry"
                  value={value.industry}
                  onChange={(event) => onChange({ industry: event.target.value })}
                >
                  <option value="">All industries</option>
                  {industries.map((row) => (
                    <option key={row.value} value={row.value}>
                      {row.label}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="flex flex-col gap-phi-4 text-dense">
                Usage
                <Select
                  aria-label="Usage"
                  value={value.usage}
                  onChange={(event) => {
                    const next = event.target.value;
                    onChange({ usage: isAnalyticsUsage(next) ? next : "" });
                  }}
                >
                  <option value="">All usage</option>
                  {analyticsUsages.map((usage) => (
                    <option key={usage} value={usage}>
                      {analyticsUsageLabels[usage]}
                    </option>
                  ))}
                </Select>
              </label>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
