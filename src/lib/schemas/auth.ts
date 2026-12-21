import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(12, "Use at least 12 characters")
  .max(128, "Use at most 128 characters");

export const loginSchema = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    nextPassword: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm the new password"),
  })
  .refine((value) => value.nextPassword === value.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })
  .refine((value) => value.nextPassword !== value.currentPassword, {
    message: "Choose a password you have not used for this sign-in",
    path: ["nextPassword"],
  });

export const createUserSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(120),
  email: z.email("Enter a valid email address"),
  role: z.enum(["ADMIN", "EXECUTIVE"]),
  temporaryPassword: passwordSchema,
});

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(1, "Enter a name").max(120).optional(),
    role: z.enum(["ADMIN", "EXECUTIVE"]).optional(),
    isActive: z.boolean().optional(),
    temporaryPassword: passwordSchema.optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined ||
      value.role !== undefined ||
      value.isActive !== undefined ||
      value.temporaryPassword !== undefined,
    { message: "Nothing to update" },
  );

export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
