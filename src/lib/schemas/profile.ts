import { z } from "zod";

export const updateProfileSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(120),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
