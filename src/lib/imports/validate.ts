import { leadWriteSchema } from "@/lib/schemas/lead";
import type { MappedImportRow } from "@/lib/imports/map";
import { normalizeEmail, normalizeUrl } from "@/lib/leads/normalize";

export type RowIssue = {
  field: string;
  message: string;
};

export type ValidatedImportRow = {
  mapped: MappedImportRow;
  errors: RowIssue[];
  warnings: RowIssue[];
};

export function validateMappedRow(mapped: MappedImportRow): ValidatedImportRow {
  const errors: RowIssue[] = [];
  const warnings: RowIssue[] = [];

  if (!mapped.companyName.trim()) {
    errors.push({ field: "companyName", message: "Company name is required." });
  }
  if (!mapped.email.trim()) {
    errors.push({ field: "email", message: "Email is required." });
  }

  const parsed = leadWriteSchema.safeParse({
    firstName: mapped.firstName,
    lastName: mapped.lastName,
    companyName: mapped.companyName || "pending",
    email: mapped.email || "invalid@example.com",
    industry: mapped.industry,
    website: mapped.website,
    employeeCountRaw: mapped.employeeCountRaw,
    gapsFindings: mapped.gapsFindings,
    poc: mapped.poc,
    designation: mapped.designation,
    pocLinkedin: mapped.pocLinkedin,
    companyLinkedin: mapped.companyLinkedin,
    possibleSolutions: mapped.possibleSolutions,
    templateSrNo: mapped.templateSrNo,
  });

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "form");
      if (field === "companyName" && !mapped.companyName.trim()) {
        continue;
      }
      if (field === "email" && !mapped.email.trim()) {
        continue;
      }
      if (field === "email" && mapped.email.trim()) {
        errors.push({ field, message: "Enter a valid email address." });
        continue;
      }
      errors.push({ field, message: issue.message });
    }
  }

  if (mapped.email.trim()) {
    mapped.email = normalizeEmail(mapped.email);
  }
  if (mapped.website) {
    mapped.website = normalizeUrl(mapped.website) ?? mapped.website;
  }
  if (!mapped.industry) {
    warnings.push({ field: "industry", message: "Industry is empty." });
  }
  if (!mapped.website) {
    warnings.push({ field: "website", message: "Website is empty." });
  }

  return { mapped, errors, warnings };
}
