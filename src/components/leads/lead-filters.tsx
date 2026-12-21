"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useCurrentUser } from "@/components/auth/user-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { leadStatuses } from "@/lib/schemas/lead";

type LeadFiltersProps = {
  search: string;
  document: FilterDocument;
  onSearch: (value: string) => void;
  onChange: (document: FilterDocument) => void;
};

function chipLabel(rule: FilterRule): string {
  const field = filterFieldLabels[rule.field];
  const op = operatorLabels[rule.op] ?? rule.op;
  if (rule.op === "empty" || rule.op === "not_empty" || rule.op === "today" || rule.op === "last_7" || rule.op === "last_30" || rule.op === "this_month" || rule.op === "never") {
    return `${field} ${op}`;
  }
  if (rule.value && typeof rule.value === "object" && !Array.isArray(rule.value)) {
    return `${field} ${op} ${rule.value.from ?? ""}–${rule.value.to ?? ""}`;
  }
  return `${field} ${op} ${Array.isArray(rule.value) ? rule.value.join(", ") : (rule.value ?? "")}`;
}

export function LeadFilters({ search, document, onSearch, onChange }: LeadFiltersProps) {
  const user = useCurrentUser();
  const [field, setField] = useState<FilterField>("companyName");
  const [op, setOp] = useState("contains");
  const [value, setValue] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const operators = operatorsFor(field);
  const kind = fieldKind(field);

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
    } else if (op !== "empty" && op !== "not_empty" && op !== "today" && op !== "last_7" && op !== "last_30" && op !== "this_month" && op !== "never") {
      nextRule.value = value;
    }
    const groups = document.groups.length > 0 ? document.groups.map((group) => ({ ...group, rules: [...group.rules] })) : [{ combinator: "AND" as const, rules: [] }];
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

  const availableFields = filterFields.filter((item) => item !== "ownerId" || user.role === "ADMIN");

  return (
    <section className="flex flex-col gap-phi-13 rounded-control border border-border bg-surface-raised p-phi-13">
      <div className="flex flex-col gap-phi-8 lg:flex-row">
        <Input
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          placeholder="Search name, company, email, website, or POC"
          aria-label="Search leads"
        />
        <select
          className="h-10 rounded-control border border-border bg-surface px-phi-8 text-dense"
          value={document.combinator}
          aria-label="Group combinator"
          onChange={(event) =>
            onChange({ ...document, combinator: event.target.value === "OR" ? "OR" : "AND" })
          }
        >
          <option value="AND">Match all groups</option>
          <option value="OR">Match any group</option>
        </select>
      </div>

      <div className="grid gap-phi-8 lg:grid-cols-[1fr_1fr_1fr_auto]">
        <select
          className="h-10 rounded-control border border-border bg-surface px-phi-8 text-dense"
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
        </select>
        <select
          className="h-10 rounded-control border border-border bg-surface px-phi-8 text-dense"
          value={op}
          aria-label="Filter operator"
          onChange={(event) => setOp(event.target.value)}
        >
          {operators.map((item) => (
            <option key={item} value={item}>
              {operatorLabels[item] ?? item}
            </option>
          ))}
        </select>
        {op === "empty" || op === "not_empty" || op === "today" || op === "last_7" || op === "last_30" || op === "this_month" || op === "never" ? (
          <p className="flex h-10 items-center text-dense text-text-muted">No value needed</p>
        ) : op === "custom_range" || op === "between" ? (
          <div className="flex gap-phi-8">
            <Input value={from} onChange={(event) => setFrom(event.target.value)} aria-label="Filter from" placeholder="From" />
            <Input value={to} onChange={(event) => setTo(event.target.value)} aria-label="Filter to" placeholder="To" />
          </div>
        ) : field === "status" ? (
          <select className="h-10 rounded-control border border-border bg-surface px-phi-8 text-dense" value={value} aria-label="Filter value" onChange={(event) => setValue(event.target.value)}>
            <option value="">Choose status</option>
            {leadStatuses.map((status) => (
              <option key={status} value={status}>
                {status.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        ) : field === "ownerId" ? (
          <select className="h-10 rounded-control border border-border bg-surface px-phi-8 text-dense" value={value} aria-label="Filter value" onChange={(event) => setValue(event.target.value)}>
            <option value="">Choose owner</option>
            {(owners.data ?? []).map((owner) => (
              <option key={owner.id} value={owner.id}>
                {owner.name}
              </option>
            ))}
          </select>
        ) : field === "importBatchId" ? (
          <select className="h-10 rounded-control border border-border bg-surface px-phi-8 text-dense" value={value} aria-label="Filter value" onChange={(event) => setValue(event.target.value)}>
            <option value="">Choose import</option>
            {(batches.data ?? []).map((batch) => (
              <option key={batch.id} value={batch.id}>
                {batch.fileName}
              </option>
            ))}
          </select>
        ) : field === "listId" ? (
          <select className="h-10 rounded-control border border-border bg-surface px-phi-8 text-dense" value={value} aria-label="Filter value" onChange={(event) => setValue(event.target.value)}>
            <option value="">Choose list</option>
            {(lists.data ?? []).map((list) => (
              <option key={list.id} value={list.id}>
                {list.name}
              </option>
            ))}
          </select>
        ) : field === "duplicate" || field === "suppressed" ? (
          <select className="h-10 rounded-control border border-border bg-surface px-phi-8 text-dense" value={value} aria-label="Filter value" onChange={(event) => setValue(event.target.value)}>
            <option value="true">Yes</option>
            <option value="false">No</option>
          </select>
        ) : (
          <Input value={value} onChange={(event) => setValue(event.target.value)} aria-label="Filter value" placeholder={kind === "number" ? "Number" : "Value"} />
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
                groups: [...document.groups, { combinator: document.groups[0]?.combinator === "AND" ? "OR" : "AND", rules: [] }],
              })
            }
          >
            Add {document.combinator === "AND" ? "OR" : "AND"} group
          </Button>
          {document.groups.map((group, index) => (
            <select
              key={`group-${index}`}
              className="h-8 rounded-control border border-border bg-surface px-phi-8 text-dense"
              value={group.combinator}
              aria-label={`Group ${index + 1} combinator`}
              onChange={(event) => {
                const groups = document.groups.map((item, itemIndex) =>
                  itemIndex === index ? { ...item, combinator: event.target.value === "OR" ? "OR" as const : "AND" as const } : item,
                );
                onChange({ ...document, groups });
              }}
            >
              <option value="AND">Group {index + 1}: AND</option>
              <option value="OR">Group {index + 1}: OR</option>
            </select>
          ))}
        </div>
      ) : null}

      {search || chips.length > 0 ? (
        <div className="flex flex-wrap gap-phi-8">
          {search ? (
            <button
              type="button"
              className="rounded-full border border-border px-phi-8 py-phi-4 text-dense"
              onClick={() => onSearch("")}
            >
              Search: {search} ×
            </button>
          ) : null}
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              className="rounded-full border border-border px-phi-8 py-phi-4 text-dense"
              onClick={() => removeRule(chip.group, chip.rule)}
            >
              {chip.label} ×
            </button>
          ))}
          <Button size="sm" variant="ghost" onClick={() => onChange(emptyFilterDocument)}>
            Clear filters
          </Button>
        </div>
      ) : null}
    </section>
  );
}
