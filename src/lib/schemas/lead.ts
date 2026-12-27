import { z } from "zod";

export const leadStatuses = [
  "NEW",
  "IN_LIST",
  "EXPORTED",
  "CONTACTED",
  "REPLIED",
  "INTERESTED",
  "NOT_INTERESTED",
  "BOUNCED",
  "UNSUBSCRIBED",
] as const;

export type LeadStatus = (typeof leadStatuses)[number];

const optionalText = z.string().trim().max(5000).optional();

const optionalUrl = z
  .string()
  .trim()
  .max(500)
  .optional()
  .refine((value) => !value || /^https?:\/\/.+/i.test(value) || /^[\w.-]+\.[a-z]{2,}/i.test(value), {
    message: "Enter a valid URL",
  });

export const leadWriteSchema = z.object({
  firstName: optionalText,
  lastName: optionalText,
  companyName: z.string().trim().min(1, "Company name is required").max(200),
  email: z.email("Enter a valid email address"),
  industry: optionalText,
  website: optionalUrl,
  employeeCountRaw: optionalText,
  gapsFindings: optionalText,
  poc: optionalText,
  designation: optionalText,
  pocLinkedin: optionalUrl,
  companyLinkedin: optionalUrl,
  possibleSolutions: optionalText,
  templateSrNo: optionalText,
  status: z.enum(leadStatuses).optional(),
  ownerId: z.string().trim().min(1).optional(),
});

export const leadPatchSchema = leadWriteSchema.partial().refine(
  (value) => Object.values(value).some((item) => item !== undefined),
  { message: "Nothing to update" },
);

export const leadSortFields = [
  "updatedAt",
  "createdAt",
  "companyName",
  "email",
  "firstName",
  "lastName",
  "industry",
  "status",
  "lastContactedAt",
  "lastExportedAt",
  "timesContacted",
  "timesExported",
  "designation",
  "poc",
] as const;

export const leadQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
  sort: z.enum(leadSortFields).default("updatedAt"),
  dir: z.enum(["asc", "desc"]).default("desc"),
  sorts: z.string().trim().max(200).optional(),
  archived: z.enum(["0", "1"]).default("0"),
  q: z.string().trim().max(200).optional(),
  filter: z.string().trim().max(20000).optional(),
  listId: z.string().trim().min(1).optional(),
});

export const duplicateCheckSchema = z.object({
  email: z.string().trim().optional(),
  website: z.string().trim().optional(),
  pocLinkedin: z.string().trim().optional(),
  companyLinkedin: z.string().trim().optional(),
  excludeId: z.string().trim().optional(),
});

export const leadBulkSchema = z
  .object({
    ids: z.array(z.string().min(1)).max(50000).optional(),
    match: z
      .object({
        q: z.string().trim().max(200).optional(),
        filter: z.string().trim().max(20000).optional(),
        archived: z.enum(["0", "1"]).optional(),
        listId: z.string().trim().min(1).optional(),
      })
      .optional(),
    action: z.enum(["archive", "restore", "purge", "status", "assign", "edit"]),
    status: z.enum(leadStatuses).optional(),
    ownerId: z.string().min(1).optional(),
    fields: leadPatchSchema.optional(),
  })
  .refine((value) => (value.ids && value.ids.length > 0) || value.match, {
    message: "Select leads or a matching filter.",
  });

export type LeadWriteInput = z.infer<typeof leadWriteSchema>;
export type LeadPatchInput = z.infer<typeof leadPatchSchema>;
export type LeadQuery = z.infer<typeof leadQuerySchema>;
export type LeadBulkInput = z.infer<typeof leadBulkSchema>;
