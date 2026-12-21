import type { ColumnMapping, LeadImportField } from "@/lib/imports/fields";
import { isLeadImportField } from "@/lib/imports/fields";

export type MappedImportRow = {
  firstName: string;
  lastName: string;
  companyName: string;
  email: string;
  industry: string;
  website: string;
  employeeCountRaw: string;
  gapsFindings: string;
  poc: string;
  designation: string;
  pocLinkedin: string;
  companyLinkedin: string;
  possibleSolutions: string;
  templateSrNo: string;
  customFields: Record<string, string>;
};

const emptyMapped = (): MappedImportRow => ({
  firstName: "",
  lastName: "",
  companyName: "",
  email: "",
  industry: "",
  website: "",
  employeeCountRaw: "",
  gapsFindings: "",
  poc: "",
  designation: "",
  pocLinkedin: "",
  companyLinkedin: "",
  possibleSolutions: "",
  templateSrNo: "",
  customFields: {},
});

export function mapRow(headers: string[], cells: string[], mapping: ColumnMapping): MappedImportRow {
  const mapped = emptyMapped();

  headers.forEach((header, index) => {
    const target = mapping[header] ?? "ignore";
    const value = (cells[index] ?? "").trim();
    if (target === "ignore" || !value) {
      return;
    }
    if (target.startsWith("custom:")) {
      mapped.customFields[target.slice("custom:".length) || header] = value;
      return;
    }
    if (isLeadImportField(target)) {
      mapped[target] = value;
    }
  });

  return mapped;
}

export function mappingHasRequiredFields(mapping: ColumnMapping): boolean {
  const targets = new Set(Object.values(mapping));
  return targets.has("companyName") && targets.has("email");
}

export function mappedFieldValue(row: MappedImportRow, field: LeadImportField): string {
  return row[field];
}
