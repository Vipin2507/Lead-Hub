import { z } from "zod";
import { columnStateSchema, filterDocumentSchema } from "@/lib/schemas/filter";

export const listWriteSchema = z.object({
  name: z.string().trim().min(1, "Name the list").max(120),
  description: z.string().trim().max(500).optional(),
  type: z.enum(["STATIC", "SMART"]).default("STATIC"),
  color: z.string().trim().max(40).optional(),
  filterJson: filterDocumentSchema.optional(),
  leadIds: z.array(z.string().min(1)).max(50000).optional(),
  fromFilter: z.boolean().optional(),
  query: z
    .object({
      q: z.string().trim().max(200).optional(),
      filter: filterDocumentSchema.optional(),
      archived: z.enum(["0", "1"]).optional(),
      listId: z.string().min(1).optional(),
    })
    .optional(),
});

export const listPatchSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(500).nullable().optional(),
    color: z.string().trim().max(40).optional(),
    filterJson: filterDocumentSchema.optional(),
    archived: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: "Nothing to update",
  });

export const listMembersSchema = z.object({
  leadIds: z.array(z.string().min(1)).min(1).max(50000),
});

export const listSplitSchema = z.object({
  parts: z.number().int().min(2).max(50),
  namePrefix: z.string().trim().min(1).max(80).optional(),
});

export const listCombineSchema = z.object({
  name: z.string().trim().min(1).max(120),
  operation: z.enum(["union", "intersect", "subtract"]),
  leftId: z.string().min(1),
  rightId: z.string().min(1),
});

export const savedViewWriteSchema = z.object({
  name: z.string().trim().min(1, "Name the view").max(80),
  filterJson: filterDocumentSchema,
  columnState: columnStateSchema,
});

export type ListWriteInput = z.infer<typeof listWriteSchema>;
export type ListPatchInput = z.infer<typeof listPatchSchema>;
export type ListMembersInput = z.infer<typeof listMembersSchema>;
export type ListSplitInput = z.infer<typeof listSplitSchema>;
export type ListCombineInput = z.infer<typeof listCombineSchema>;
export type SavedViewWriteInput = z.infer<typeof savedViewWriteSchema>;
