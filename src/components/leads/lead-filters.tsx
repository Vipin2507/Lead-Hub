"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import { useCurrentUser } from "@/components/auth/user-provider";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { leadStatusLabels } from "@/lib/analytics/query";
import { readApiError } from "@/lib/leads/client";
import {
  emptyFilterDocument,
  fieldKind,
  filterFieldLabels,
  filterFields,
  operatorLabels,
  operatorsFor,
  type FilterDocument,
  type FilterField,
  type FilterRule,
} from "@/lib/schemas/filter";
import { leadStatuses, type LeadStatus } from "@/lib/schemas/lead";
import { cn } from "@/lib/utils";

const storageKey = "leadhub-leads-filters";

type LeadFiltersProps = {
  search: string;
  document: FilterDocument;
  onSearch: (value: string) => void;
  onChange: (document: FilterDocument) => void;
};

type QuickFilterId = "all" | "new" | "unused" | "contacted" | "last_7" | "last_30";

const quickFilters: { id: QuickFilterId; label: string }[] = [
  { id: "all", label: "All leads" },
  { id: "new", label: "New" },
  { id: "unused", label: "Unused" },
  { id: "contacted", label: "Contacted" },
  { id: "last_7", label: "Last 7 days" },
  { id: "last_30", label: "Last 30 days" },
];

function chipLabel(rule: FilterRule): string {
  const field = filterFieldLabels[rule.field];
  const op = operatorLabels[rule.op] ?? rule.op;
  if (
    rule.op === "empty" ||
    rule.op === "not_empty" ||
    rule.op === "today" ||
    rule.op === "last_7" ||
    rule.op === "last_30" ||
    rule.op === "this_month" ||
    rule.op === "never"
  ) {
    return `${field} ${op}`;
  }
  if (rule.value && typeof rule.value === "object" && !Array.isArray(rule.value)) {
    return `${field} ${op} ${rule.value.from ?? ""}–${rule.value.to ?? ""}`;
  }
  if (rule.field === "status" && typeof rule.value === "string" && rule.value in leadStatusLabels) {
    return `${field} ${op} ${leadStatusLabels[rule.value as LeadStatus]}`;
  }
  if (rule.field === "status" && Array.isArray(rule.value)) {
    return `${field} ${op} ${rule.value
      .map((item) => (item in leadStatusLabels ? leadStatusLabels[item as LeadStatus] : item))
      .join(", ")}`;
  }
  return `${field} ${op} ${Array.isArray(rule.value) ? rule.value.join(", ") : (rule.value ?? "")}`;
}

function subscribeFiltersOpen(onStoreChange: () => void): () => void {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener("leadhub-leads-filters", onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener("leadhub-leads-filters", onStoreChange);
  };
}

function readFiltersOpen(): boolean {
  return window.localStorage.getItem(storageKey) !== "collapsed";
}

function writeFiltersOpen(open: boolean): void {
  window.localStorage.setItem(storageKey, open ? "expanded" : "collapsed");
  window.dispatchEvent(new Event("leadhub-leads-filters"));
}

function useFiltersOpen(): boolean {
  return useSyncExternalStore(subscribeFiltersOpen, readFiltersOpen, () => true);
}

function firstGroupRules(document: FilterDocument): FilterRule[] {
  return document.groups[0]?.rules ?? [];
}

function hasRule(document: FilterDocument, match: (rule: FilterRule) => boolean): boolean {
  return document.groups.some((group) => group.rules.some(match));
}

function replaceRules(
  document: FilterDocument,
  drop: (rule: FilterRule) => boolean,
  add: FilterRule[],
): FilterDocument {
  const groups =
    document.groups.length > 0
      ? document.groups.map((group, index) =>
          index === 0 ? { ...group, rules: [...group.rules.filter((rule) => !drop(rule)), ...add] } : group,
        )
      : [{ combinator: "AND" as const, rules: add }];
  return { ...document, groups: groups.filter((group) => group.rules.length > 0) };
}

function activeQuickFilter(document: FilterDocument): QuickFilterId | null {
  const rules = firstGroupRules(document);
  if (document.groups.length === 0) {
    return "all";
  }
  if (
    rules.some((rule) => rule.field === "status" && rule.op === "is" && rule.value === "NEW") &&
    document.groups.length === 1 &&
    rules.length === 1
  ) {
    return "new";
  }
  if (
    hasRule(document, (rule) => rule.field === "timesExported" && rule.op === "is" && rule.value === 0) &&
    hasRule(document, (rule) => rule.field === "timesContacted" && rule.op === "is" && rule.value === 0)
  ) {
    return "unused";
  }
  if (rules.some((rule) => rule.field === "timesContacted" && rule.op === "is_not" && rule.value === 0)) {
    return "contacted";
  }
  if (rules.some((rule) => rule.field === "createdAt" && rule.op === "last_7")) {
    return "last_7";
  }
  if (rules.some((rule) => rule.field === "createdAt" && rule.op === "last_30")) {
    return "last_30";
  }
  return null;
}

export function LeadFilters({ search, document, onSearch, onChange }: LeadFiltersProps) {
  const user = useCurrentUser();
  const open = useFiltersOpen();
  const [field, setField] = useState<FilterField>("companyName");
  const [op, setOp] = useState("contains");
  const [value, setValue] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const operators = operatorsFor(field);
  const kind = fieldKind(field);
  const activeQuick = activeQuickFilter(document);

  const owners = useQuery({
    queryKey: ["admin-users"],
    enabled: user.role === "ADMIN",
    queryFn: async () => {
      const response = await fetch("/api/admin/users");
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
      const payload = (await response.json()) as { data: { id: string; name: string }[] };
      return payload.data;
    },
  });
  const batches = useQuery({
    queryKey: ["imports"],
    queryFn: async () => {
      const response = await fetch("/api/imports");
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
      const payload = (await response.json()) as { data: { id: string; fileName: string }[] };
      return payload.data;
    },
  });
  const lists = useQuery({
    queryKey: ["lists"],
    queryFn: async () => {
      const response = await fetch("/api/lists");
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
      const payload = (await response.json()) as { data: { id: string; name: string }[] };
      return payload.data;
    },
  });

  const chips = useMemo(() => {
    const items: { key: string; label: string; group: number; rule: number }[] = [];
    document.groups.forEach((group, groupIndex) => {
      group.rules.forEach((rule, ruleIndex) => {
        items.push({
          key: `${groupIndex}-${ruleIndex}`,
          label: chipLabel(rule),
          group: groupIndex,
          rule: ruleIndex,
        });
      });
    });
    return items;
  }, [document]);

  function addRule() {
    const nextRule: FilterRule = { field, op };
    if (op === "custom_range" || op === "between") {
      nextRule.value = { from, to };
    } else if (
      op !== "empty" &&
      op !== "not_empty" &&
      op !== "today" &&
      op !== "last_7" &&
      op !== "last_30" &&
      op !== "this_month" &&
      op !== "never"
    ) {
      nextRule.value = kind === "number" && value !== "" ? Number(value) : value;
    }
    const groups =
      document.groups.length > 0
        ? document.groups.map((group) => ({ ...group, rules: [...group.rules] }))
        : [{ combinator: "AND" as const, rules: [] }];
    groups[0]?.rules.push(nextRule);
    onChange({ ...document, groups });
    setValue("");
    setFrom("");
    setTo("");
  }

  function removeRule(groupIndex: number, ruleIndex: number) {
    const groups = document.groups
      .map((group, index) =>
        index === groupIndex ? { ...group, rules: group.rules.filter((_, item) => item !== ruleIndex) } : group,
      )
      .filter((group) => group.rules.length > 0);
    onChange({ ...document, groups });
  }

  function applyQuickFilter(id: QuickFilterId) {
    if (id === "all") {
      onChange(emptyFilterDocument);
      return;
    }
    if (id === "new") {
      onChange(
        replaceRules(
          document,
          (rule) => rule.field === "status" || rule.field === "timesExported" || rule.field === "timesContacted",
          [{ field: "status", op: "is", value: "NEW" }],
        ),
      );
      return;
    }
    if (id === "unused") {
      onChange(
        replaceRules(
          document,
          (rule) => rule.field === "timesExported" || rule.field === "timesContacted" || rule.field === "status",
          [
            { field: "timesExported", op: "is", value: 0 },
            { field: "timesContacted", op: "is", value: 0 },
            { field: "status", op: "in_list", value: ["NEW", "IN_LIST", "EXPORTED"] },
          ],
        ),
      );
      return;
    }
    if (id === "contacted") {
      onChange(
        replaceRules(
          document,
          (rule) => rule.field === "timesExported" || rule.field === "timesContacted" || rule.field === "status",
          [{ field: "timesContacted", op: "is_not", value: 0 }],
        ),
      );
      return;
    }
    onChange(
      replaceRules(document, (rule) => rule.field === "createdAt", [
        { field: "createdAt", op: id === "last_7" ? "last_7" : "last_30" },
      ]),
    );
  }

  const availableFields = filterFields.filter((item) => item !== "ownerId" || user.role === "ADMIN");
  const extraCount = chips.length + (search ? 1 : 0);

  return (
    <section
      data-testid="lead-filters"
      className="rounded-control border border-border bg-surface-raised shadow-card"
    >
      <div className="flex flex-col gap-phi-8 px-phi-13 py-phi-8">
        <div className="flex flex-wrap items-center justify-between gap-phi-8">
          <button
            type="button"
            data-testid="lead-filters-toggle"
            className="inline-flex items-center gap-phi-8 text-dense font-medium"
            aria-expanded={open}
            aria-controls="lead-filter-panel"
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
              className={cn(
                "size-4 text-text-muted transition-transform duration-[220ms] ease-out",
                open && "rotate-180",
              )}
              aria-hidden="true"
            />
          </button>
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-phi-4">
            {search ? (
              <button
                type="button"
                className="inline-flex max-w-full items-center gap-phi-4 rounded-full border border-border bg-surface px-phi-8 py-px text-[12px]"
                onClick={() => onSearch("")}
              >
                <span className="truncate">Search: {search}</span>
                <X className="size-3 text-text-muted" aria-hidden="true" />
              </button>
            ) : null}
            {chips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                className="inline-flex max-w-full items-center gap-phi-4 rounded-full border border-border bg-surface px-phi-8 py-px text-[12px]"
                onClick={() => removeRule(chip.group, chip.rule)}
              >
                <span className="truncate">{chip.label}</span>
                <X className="size-3 text-text-muted" aria-hidden="true" />
              </button>
            ))}
            {extraCount > 0 ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  onSearch("");
                  onChange(emptyFilterDocument);
                }}
              >
                Clear filters
              </Button>
            ) : null}
          </div>
        </div>
        <div className="flex flex-col gap-phi-8 lg:flex-row lg:items-center">
          <Input
            className="lg:max-w-sm"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder="Search name, company, email, website, or POC"
            aria-label="Search leads"
          />
          <div className="flex flex-wrap gap-phi-4">
            {quickFilters.map((item) => (
              <Button
                key={item.id}
                type="button"
                size="sm"
                variant={activeQuick === item.id ? "primary" : "secondary"}
                onClick={() => applyQuickFilter(item.id)}
              >
                {item.label}
              </Button>
            ))}
          </div>
        </div>
      </div>

      {open ? (
        <div id="lead-filter-panel" className="border-t border-border px-phi-13 py-phi-8">
          <div className="flex flex-col gap-phi-8">
            <div className="flex flex-col gap-phi-8 lg:flex-row">
              <Select
                className="lg:w-56"
                value={document.combinator}
                aria-label="Group combinator"
                onChange={(event) =>
                  onChange({ ...document, combinator: event.target.value === "OR" ? "OR" : "AND" })
                }
              >
                <option value="AND">Match all groups</option>
                <option value="OR">Match any group</option>
              </Select>
            </div>

            <div className="grid gap-phi-8 lg:grid-cols-[1fr_1fr_1fr_auto]">
              <Select
                value={field}
                aria-label="Filter field"
                onChange={(event) => {
                  const next = event.target.value as FilterField;
                  setField(next);
                  setOp(operatorsFor(next)[0] ?? "is");
                }}
              >
                {availableFields.map((item) => (
                  <option key={item} value={item}>
                    {filterFieldLabels[item]}
                  </option>
                ))}
              </Select>
              <Select value={op} aria-label="Filter operator" onChange={(event) => setOp(event.target.value)}>
                {operators.map((item) => (
                  <option key={item} value={item}>
                    {operatorLabels[item] ?? item}
                  </option>
                ))}
              </Select>
              {op === "empty" ||
              op === "not_empty" ||
              op === "today" ||
              op === "last_7" ||
              op === "last_30" ||
              op === "this_month" ||
              op === "never" ? (
                <p className="flex h-10 items-center text-dense text-text-muted">No value needed</p>
              ) : op === "custom_range" ? (
                <div className="flex gap-phi-8">
                  <DatePicker value={from} onChange={setFrom} aria-label="Filter from" placeholder="From" />
                  <DatePicker value={to} onChange={setTo} aria-label="Filter to" placeholder="To" />
                </div>
              ) : op === "between" ? (
                <div className="flex gap-phi-8">
                  <Input
                    value={from}
                    onChange={(event) => setFrom(event.target.value)}
                    aria-label="Filter from"
                    placeholder="From"
                  />
                  <Input
                    value={to}
                    onChange={(event) => setTo(event.target.value)}
                    aria-label="Filter to"
                    placeholder="To"
                  />
                </div>
              ) : field === "status" ? (
                <Select value={value} aria-label="Filter value" onChange={(event) => setValue(event.target.value)}>
                  <option value="">Choose status</option>
                  {leadStatuses.map((status) => (
                    <option key={status} value={status}>
                      {leadStatusLabels[status]}
                    </option>
                  ))}
                </Select>
              ) : field === "ownerId" ? (
                <Select value={value} aria-label="Filter value" onChange={(event) => setValue(event.target.value)}>
                  <option value="">Choose owner</option>
                  {(owners.data ?? []).map((owner) => (
                    <option key={owner.id} value={owner.id}>
                      {owner.name}
                    </option>
                  ))}
                </Select>
              ) : field === "importBatchId" ? (
                <Select value={value} aria-label="Filter value" onChange={(event) => setValue(event.target.value)}>
                  <option value="">Choose import</option>
                  {(batches.data ?? []).map((batch) => (
                    <option key={batch.id} value={batch.id}>
                      {batch.fileName}
                    </option>
                  ))}
                </Select>
              ) : field === "listId" ? (
                <Select value={value} aria-label="Filter value" onChange={(event) => setValue(event.target.value)}>
                  <option value="">Choose list</option>
                  {(lists.data ?? []).map((list) => (
                    <option key={list.id} value={list.id}>
                      {list.name}
                    </option>
                  ))}
                </Select>
              ) : field === "duplicate" || field === "suppressed" ? (
                <Select
                  value={value || "true"}
                  aria-label="Filter value"
                  onChange={(event) => setValue(event.target.value)}
                >
                  <option value="true">Yes</option>
                  <option value="false">No</option>
                </Select>
              ) : (
                <Input
                  value={value}
                  onChange={(event) => setValue(event.target.value)}
                  aria-label="Filter value"
                  placeholder={kind === "number" ? "Number" : "Value"}
                />
              )}
              <Button variant="secondary" onClick={addRule}>
                Add filter
              </Button>
            </div>

            {document.groups.length > 0 ? (
              <div className="flex flex-wrap gap-phi-8">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    onChange({
                      ...document,
                      groups: [
                        ...document.groups,
                        { combinator: document.groups[0]?.combinator === "AND" ? "OR" : "AND", rules: [] },
                      ],
                    })
                  }
                >
                  Add {document.combinator === "AND" ? "OR" : "AND"} group
                </Button>
                {document.groups.map((group, index) => (
                  <Select
                    key={`group-${index}`}
                    className="h-8 w-auto text-dense"
                    value={group.combinator}
                    aria-label={`Group ${index + 1} combinator`}
                    onChange={(event) => {
                      const groups = document.groups.map((item, itemIndex) =>
                        itemIndex === index
                          ? { ...item, combinator: event.target.value === "OR" ? "OR" as const : "AND" as const }
                          : item,
                      );
                      onChange({ ...document, groups });
                    }}
                  >
                    <option value="AND">Group {index + 1}: AND</option>
                    <option value="OR">Group {index + 1}: OR</option>
                  </Select>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
