import { z } from "zod";

export const filterCombinators = ["AND", "OR"] as const;

export const textOperators = [
  "is",
  "is_not",
  "contains",
  "starts_with",
  "in_list",
  "empty",
  "not_empty",
] as const;

export const numberOperators = ["is", "is_not", "between", "empty", "not_empty"] as const;

export const dateOperators = [
  "today",
  "last_7",
  "last_30",
  "this_month",
  "custom_range",
  "never",
] as const;

export const enumOperators = ["is", "is_not", "in_list", "empty", "not_empty"] as const;

export const flagOperators = ["is"] as const;

export const filterFields = [
  "firstName",
  "lastName",
  "companyName",
  "email",
  "industry",
  "website",
  "employeeCountRaw",
  "employeeMin",
  "employeeMax",
  "gapsFindings",
  "poc",
  "designation",
  "pocLinkedin",
  "companyLinkedin",
  "possibleSolutions",
  "templateSrNo",
  "status",
  "ownerId",
  "importBatchId",
  "listId",
  "timesContacted",
  "timesExported",
  "createdAt",
  "lastExportedAt",
  "lastContactedAt",
  "duplicate",
  "suppressed",
] as const;

export type FilterField = (typeof filterFields)[number];
export type FilterCombinator = (typeof filterCombinators)[number];

const rangeValueSchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
});

export const filterRuleSchema = z.object({
  field: z.enum(filterFields),
  op: z.string().trim().min(1),
  value: z
    .union([z.string(), z.number(), z.array(z.string()), rangeValueSchema])
    .optional(),
});

export const filterGroupSchema = z.object({
  combinator: z.enum(filterCombinators).default("AND"),
  rules: z.array(filterRuleSchema).max(40),
});

export const filterDocumentSchema = z.object({
  search: z.string().trim().max(200).optional(),
  combinator: z.enum(filterCombinators).default("AND"),
  groups: z.array(filterGroupSchema).max(8).default([]),
});

export const columnStateSchema = z.object({
  order: z.array(z.string()).default([]),
  hidden: z.array(z.string()).default([]),
  widths: z.record(z.string(), z.number().int().min(80).max(640)).default({}),
  pinned: z.array(z.string()).default([]),
});

export type FilterRule = z.infer<typeof filterRuleSchema>;
export type FilterGroup = z.infer<typeof filterGroupSchema>;
export type FilterDocument = z.infer<typeof filterDocumentSchema>;
export type ColumnState = z.infer<typeof columnStateSchema>;
export type RangeValue = z.infer<typeof rangeValueSchema>;

export const emptyFilterDocument: FilterDocument = {
  combinator: "AND",
  groups: [],
};

export function parseFilterDocument(raw: string | undefined): FilterDocument {
  if (!raw?.trim()) {
    return emptyFilterDocument;
  }
  const parsed: unknown = JSON.parse(raw);
  return filterDocumentSchema.parse(parsed);
}

export function fieldKind(field: FilterField): "text" | "number" | "date" | "enum" | "flag" {
  if (field === "createdAt" || field === "lastExportedAt" || field === "lastContactedAt") {
    return "date";
  }
  if (
    field === "employeeMin" ||
    field === "employeeMax" ||
    field === "timesContacted" ||
    field === "timesExported"
  ) {
    return "number";
  }
  if (field === "status" || field === "ownerId" || field === "importBatchId" || field === "listId") {
    return "enum";
  }
  if (field === "duplicate" || field === "suppressed") {
    return "flag";
  }
  return "text";
}

export function operatorsFor(field: FilterField): readonly string[] {
  const kind = fieldKind(field);
  if (kind === "date") {
    return dateOperators;
  }
  if (kind === "number") {
    return numberOperators;
  }
  if (kind === "enum") {
    return enumOperators;
  }
  if (kind === "flag") {
    return flagOperators;
  }
  return textOperators;
}

export const filterFieldLabels: Record<FilterField, string> = {
  firstName: "First name",
  lastName: "Last name",
  companyName: "Company",
  email: "Email",
  industry: "Industry",
  website: "Website",
  employeeCountRaw: "Employee count",
  employeeMin: "Employee min",
  employeeMax: "Employee max",
  gapsFindings: "Gaps and findings",
  poc: "POC",
  designation: "Designation",
  pocLinkedin: "POC LinkedIn",
  companyLinkedin: "Company LinkedIn",
  possibleSolutions: "Possible solutions",
  templateSrNo: "Template SR No.",
  status: "Status",
  ownerId: "Owner",
  importBatchId: "Import batch",
  listId: "List",
  timesContacted: "Times contacted",
  timesExported: "Times exported",
  createdAt: "Created",
  lastExportedAt: "Last exported",
  lastContactedAt: "Last contacted",
  duplicate: "Duplicate flag",
  suppressed: "Suppression",
};

export const operatorLabels: Record<string, string> = {
  is: "is",
  is_not: "is not",
  contains: "contains",
  starts_with: "starts with",
  in_list: "in list",
  empty: "empty",
  not_empty: "not empty",
  between: "between",
  today: "today",
  last_7: "last 7 days",
  last_30: "last 30 days",
  this_month: "this month",
  custom_range: "custom range",
  never: "never",
};
