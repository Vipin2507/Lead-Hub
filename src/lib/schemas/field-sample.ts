import { z } from "zod";

export const fieldSampleSchema = z.object({
  email: z.email("Enter a valid email address"),
});

export type FieldSampleValues = z.infer<typeof fieldSampleSchema>;
