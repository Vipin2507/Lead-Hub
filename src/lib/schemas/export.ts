import { z } from "zod";
import { leadImportFields } from "@/lib/imports/fields";

const matchSchema = z.object({
  q: z.string().trim().max(200).optional(),
  filter: z.string().trim().max(20000).optional(),
  archived: z.enum(["0", "1"]).optional(),
  listId: z.string().trim().min(1).optional(),
});

export const exportTargetSchema = z
  .object({
    ids: z.array(z.string().min(1)).max(50000).optional(),
    match: matchSchema.optional(),
    listId: z.string().trim().min(1).optional(),
  })
  .refine((value) => (value.ids && value.ids.length > 0) || value.match || value.listId, {
    message: "Choose leads, a filter, or a list.",
  });

export const exportPreviewSchema = exportTargetSchema.and(
  z.object({
    overrideCooldown: z.boolean().optional(),
  }),
);

export const exportCreateSchema = exportPreviewSchema.and(
  z.object({
    purpose: z.string().trim().min(1, "Enter a purpose or campaign name").max(200),
    format: z.enum(["XLSX", "CSV"]),
    columns: z.array(z.enum(leadImportFields)).min(1).max(leadImportFields.length),
    overrideReason: z.string().trim().max(500).optional(),
  }),
);

export const contactSchema = z
  .object({
    ids: z.array(z.string().min(1)).max(50000).optional(),
    match: matchSchema.optional(),
    occurredAt: z.string().trim().min(1),
    templateSrNo: z.string().trim().max(40).optional(),
  })
  .refine((value) => (value.ids && value.ids.length > 0) || value.match, {
    message: "Select leads or a matching filter.",
  });

export const statusImportSchema = z.object({
  emails: z.array(z.string().trim().min(1)).min(1).max(50000),
  status: z.enum(["REPLIED", "INTERESTED", "NOT_INTERESTED", "BOUNCED", "UNSUBSCRIBED"]),
  occurredAt: z.string().trim().optional(),
});

export const suppressionWriteSchema = z.object({
  value: z.string().trim().min(1).max(200),
  type: z.enum(["EMAIL", "DOMAIN"]),
  reason: z.string().trim().max(500).optional(),
});

export const templateWriteSchema = z.object({
  srNo: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(120),
  subject: z.string().trim().min(1).max(200),
  body: z.string().max(10000),
  isActive: z.boolean().optional(),
});

export const templatePatchSchema = templateWriteSchema.partial().refine(
  (value) => Object.values(value).some((item) => item !== undefined),
  { message: "Nothing to update" },
);

export const settingsPatchSchema = z.object({
  exportCooldownDays: z.number().int().min(1).max(365),
});

export type ExportPreviewInput = z.infer<typeof exportPreviewSchema>;
export type ExportCreateInput = z.infer<typeof exportCreateSchema>;
export type ContactInput = z.infer<typeof contactSchema>;
export type StatusImportInput = z.infer<typeof statusImportSchema>;
