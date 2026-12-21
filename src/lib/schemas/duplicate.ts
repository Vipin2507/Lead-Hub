import { z } from "zod";
import { leadStatuses } from "@/lib/schemas/lead";
import { duplicateKinds, mergeFields } from "@/lib/duplicates/pair";

export const duplicateQuerySchema = z.object({
  kind: z.enum(duplicateKinds).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

const mergeFieldSchema = z.enum(mergeFields);

export const duplicateMergeSchema = z.object({
  survivingLeadId: z.string().trim().min(1),
  mergedLeadId: z.string().trim().min(1),
  fields: z.record(mergeFieldSchema, z.string().nullable()),
});

export const duplicateDismissSchema = z.object({
  leftId: z.string().trim().min(1),
  rightId: z.string().trim().min(1),
});

export const mergeStatusSchema = z.enum(leadStatuses);

export type DuplicateQuery = z.infer<typeof duplicateQuerySchema>;
export type DuplicateMergeInput = z.infer<typeof duplicateMergeSchema>;
export type DuplicateDismissInput = z.infer<typeof duplicateDismissSchema>;
