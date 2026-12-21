import { z } from "zod";
import { isLeadImportField } from "@/lib/imports/fields";

export const duplicateActions = ["skip", "fill", "overwrite"] as const;
export type DuplicateAction = (typeof duplicateActions)[number];

const columnTargetSchema = z.string().refine(
  (value) => value === "ignore" || value.startsWith("custom:") || isLeadImportField(value),
  { message: "Choose a lead field, a custom field, or ignore." },
);

export const importMappingSchema = z.object({
  sheetName: z.string().trim().min(1).optional(),
  headerRow: z.coerce.number().int().min(1).max(50).optional(),
  mapping: z.record(z.string(), columnTargetSchema).optional(),
  defaultDuplicateAction: z.enum(duplicateActions).optional(),
});

export const importRowPatchSchema = z.object({
  rowNumber: z.number().int().min(1),
  values: z.record(z.string(), z.string()).optional(),
  duplicateAction: z.enum(duplicateActions).optional(),
});

export const importRowsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
  outcome: z.string().trim().optional(),
});

export type ImportMappingInput = z.infer<typeof importMappingSchema>;
export type ImportRowPatchInput = z.infer<typeof importRowPatchSchema>;
