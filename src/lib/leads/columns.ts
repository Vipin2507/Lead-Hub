import type { ColumnState } from "@/lib/schemas/filter";
import type { PublicLead } from "@/lib/leads/service";

export type LeadColumnId =
  | "companyName"
  | "email"
  | "person"
  | "firstName"
  | "lastName"
  | "industry"
  | "website"
  | "employeeCountRaw"
  | "poc"
  | "designation"
  | "status"
  | "ownerName"
  | "timesContacted"
  | "timesExported"
  | "lastContactedAt"
  | "lastExportedAt"
  | "createdAt"
  | "gapsFindings"
  | "possibleSolutions"
  | "templateSrNo";

export type LeadColumn = {
  id: LeadColumnId;
  label: string;
  sortField?: string;
  width: number;
};

export const leadColumns: LeadColumn[] = [
  { id: "companyName", label: "Company", sortField: "companyName", width: 180 },
  { id: "email", label: "Email", sortField: "email", width: 220 },
  { id: "person", label: "Person", sortField: "lastName", width: 160 },
  { id: "firstName", label: "First name", sortField: "firstName", width: 140 },
  { id: "lastName", label: "Last name", sortField: "lastName", width: 140 },
  { id: "industry", label: "Industry", sortField: "industry", width: 140 },
  { id: "website", label: "Website", width: 180 },
  { id: "employeeCountRaw", label: "Employees", width: 120 },
  { id: "poc", label: "POC", sortField: "poc", width: 150 },
  { id: "designation", label: "Designation", sortField: "designation", width: 150 },
  { id: "status", label: "Status", sortField: "status", width: 140 },
  { id: "ownerName", label: "Owner", width: 140 },
  { id: "timesContacted", label: "Contacted", sortField: "timesContacted", width: 110 },
  { id: "timesExported", label: "Exported", sortField: "timesExported", width: 110 },
  { id: "lastContactedAt", label: "Last contacted", sortField: "lastContactedAt", width: 160 },
  { id: "lastExportedAt", label: "Last exported", sortField: "lastExportedAt", width: 160 },
  { id: "createdAt", label: "Created", sortField: "createdAt", width: 160 },
  { id: "gapsFindings", label: "Gaps", width: 180 },
  { id: "possibleSolutions", label: "Solutions", width: 180 },
  { id: "templateSrNo", label: "Template", width: 110 },
];

export const defaultColumnState: ColumnState = {
  order: leadColumns.map((column) => column.id),
  hidden: [
    "firstName",
    "lastName",
    "industry",
    "website",
    "employeeCountRaw",
    "poc",
    "designation",
    "timesContacted",
    "timesExported",
    "lastContactedAt",
    "lastExportedAt",
    "createdAt",
    "gapsFindings",
    "possibleSolutions",
    "templateSrNo",
  ],
  widths: {},
  pinned: ["companyName"],
};

export function parseColumnState(raw: string | null): ColumnState {
  if (!raw) {
    return defaultColumnState;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return defaultColumnState;
    }
    const value = parsed as Partial<ColumnState>;
    return {
      order: value.order?.length ? value.order : defaultColumnState.order,
      hidden: value.hidden ?? defaultColumnState.hidden,
      widths: value.widths ?? {},
      pinned: value.pinned ?? defaultColumnState.pinned,
    };
  } catch {
    return defaultColumnState;
  }
}

export function visibleColumns(state: ColumnState): LeadColumn[] {
  const byId = new Map(leadColumns.map((column) => [column.id, column]));
  const ordered = state.order
    .map((id) => byId.get(id as LeadColumnId))
    .filter((column): column is LeadColumn => Boolean(column));
  const missing = leadColumns.filter((column) => !state.order.includes(column.id));
  return [...ordered, ...missing].filter((column) => !state.hidden.includes(column.id));
}

export function columnWidth(state: ColumnState, column: LeadColumn): number {
  return state.widths[column.id] ?? column.width;
}

export function cellValue(lead: PublicLead, id: LeadColumnId): string {
  if (id === "person") {
    return [lead.firstName, lead.lastName].filter(Boolean).join(" ") || "—";
  }
  if (id === "status") {
    return lead.status.replaceAll("_", " ");
  }
  if (id === "lastContactedAt" || id === "lastExportedAt" || id === "createdAt") {
    const value = lead[id];
    return value ? new Date(value).toLocaleString() : "—";
  }
  const value = lead[id];
  if (value === null || value === undefined || value === "") {
    return "—";
  }
  return String(value);
}
