import type { FilterDocument, FilterRule } from "@/lib/schemas/filter";

export function leadsHref(rules: FilterRule[]): string {
  return leadsDocumentHref({
    combinator: "AND",
    groups: [{ combinator: "AND", rules }],
  });
}

export function leadsDocumentHref(document: FilterDocument): string {
  return `/leads?filter=${encodeURIComponent(JSON.stringify(document))}`;
}

export function fieldHref(field: FilterRule["field"], value: string): string {
  if (value === "Unknown") {
    return leadsHref([{ field, op: "empty" }]);
  }
  return leadsHref([{ field, op: "is", value }]);
}

export function sizeHref(key: string): string {
  if (key === "unknown") {
    return leadsHref([{ field: "employeeMin", op: "empty" }]);
  }
  if (key === "1-10") {
    return leadsHref([{ field: "employeeMin", op: "between", value: { from: "1", to: "10" } }]);
  }
  if (key === "11-50") {
    return leadsHref([{ field: "employeeMin", op: "between", value: { from: "11", to: "50" } }]);
  }
  if (key === "51-200") {
    return leadsHref([{ field: "employeeMin", op: "between", value: { from: "51", to: "200" } }]);
  }
  if (key === "201-500") {
    return leadsHref([{ field: "employeeMin", op: "between", value: { from: "201", to: "500" } }]);
  }
  if (key === "501-1000") {
    return leadsHref([{ field: "employeeMin", op: "between", value: { from: "501", to: "1000" } }]);
  }
  return leadsHref([{ field: "employeeMin", op: "between", value: { from: "1001" } }]);
}
