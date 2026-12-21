export const leadImportFields = [
  "firstName",
  "lastName",
  "companyName",
  "email",
  "industry",
  "website",
  "employeeCountRaw",
  "gapsFindings",
  "poc",
  "designation",
  "pocLinkedin",
  "companyLinkedin",
  "possibleSolutions",
  "templateSrNo",
] as const;

export type LeadImportField = (typeof leadImportFields)[number];

export const leadImportHeaders: Record<LeadImportField, string> = {
  firstName: "First Name",
  lastName: "Last Name",
  companyName: "Company Name",
  email: "Email ID",
  industry: "Industry",
  website: "Website",
  employeeCountRaw: "Employee Count",
  gapsFindings: "Gaps & Findings",
  poc: "POC",
  designation: "Designation",
  pocLinkedin: "POC LinkedIn",
  companyLinkedin: "Company LinkedIn",
  possibleSolutions: "Possible solutions",
  templateSrNo: "Template SR No.",
};

export type ColumnTarget = LeadImportField | "ignore" | `custom:${string}`;

export type ColumnMapping = Record<string, ColumnTarget>;

const synonyms: Record<string, LeadImportField> = {
  firstname: "firstName",
  first: "firstName",
  lastname: "lastName",
  last: "lastName",
  surname: "lastName",
  companyname: "companyName",
  company: "companyName",
  organisation: "companyName",
  organization: "companyName",
  email: "email",
  emailid: "email",
  emailaddress: "email",
  mail: "email",
  industry: "industry",
  website: "website",
  web: "website",
  url: "website",
  site: "website",
  employeecount: "employeeCountRaw",
  employees: "employeeCountRaw",
  headcount: "employeeCountRaw",
  size: "employeeCountRaw",
  gapsfindings: "gapsFindings",
  gaps: "gapsFindings",
  findings: "gapsFindings",
  poc: "poc",
  pointofcontact: "poc",
  designation: "designation",
  title: "designation",
  jobtitle: "designation",
  poclinkedin: "pocLinkedin",
  linkedin: "pocLinkedin",
  personlinkedin: "pocLinkedin",
  companylinkedin: "companyLinkedin",
  possiblesolutions: "possibleSolutions",
  solutions: "possibleSolutions",
  templatesrno: "templateSrNo",
  templatesr: "templateSrNo",
  template: "templateSrNo",
  srno: "templateSrNo",
};

export function normalizeHeader(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export function autoMapHeaders(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const used = new Set<LeadImportField>();

  for (const header of headers) {
    const field = synonyms[normalizeHeader(header)];
    if (field && !used.has(field)) {
      mapping[header] = field;
      used.add(field);
    } else {
      mapping[header] = "ignore";
    }
  }

  return mapping;
}

export function isLeadImportField(value: string): value is LeadImportField {
  return (leadImportFields as readonly string[]).includes(value);
}
