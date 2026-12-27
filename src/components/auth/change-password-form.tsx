"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { changePasswordSchema, type ChangePasswordInput } from "@/lib/schemas/auth";

export function ChangePasswordForm({ stayOnPage = false }: { stayOnPage?: boolean }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", nextPassword: "", confirmPassword: "" },
  });

  async function onSubmit(values: ChangePasswordInput) {
    setFormError(null);
    const response = await fetch("/api/account/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const payload: unknown = await response.json();
    if (!response.ok) {
      const message =
        payload &&
        typeof payload === "object" &&
        "error" in payload &&
        payload.error &&
        typeof payload.error === "object" &&
        "message" in payload.error &&
        typeof payload.error.message === "string"
          ? payload.error.message
          : "The password could not be changed.";
      setFormError(message);
      return;
    }

    form.reset({ currentPassword: "", nextPassword: "", confirmPassword: "" });
    if (stayOnPage) {
      toast.success("Password changed.");
      router.refresh();
      return;
    }

    router.push("/");
    router.refresh();
  }

  return (
    <form className="flex flex-col gap-phi-13" onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <PasswordField
        id="currentPassword"
        label="Current password"
        autoComplete="current-password"
        error={form.formState.errors.currentPassword?.message}
        registration={form.register("currentPassword")}
      />
      <PasswordField
        id="nextPassword"
        label="New password"
        autoComplete="new-password"
        error={form.formState.errors.nextPassword?.message}
        registration={form.register("nextPassword")}
      />
      <PasswordField
        id="confirmPassword"
        label="Confirm new password"
        autoComplete="new-password"
        error={form.formState.errors.confirmPassword?.message}
        registration={form.register("confirmPassword")}
      />
      {formError ? (
        <p role="alert" className="text-dense text-error-fg">
          {formError}
        </p>
      ) : null}
      <Button type="submit" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? "Saving" : "Save password"}
      </Button>
    </form>
  );
}

function PasswordField({
  id,
  label,
  autoComplete,
  error,
  registration,
}: {
  id: string;
  label: string;
  autoComplete: string;
  error?: string;
  registration: ReturnType<ReturnType<typeof useForm<ChangePasswordInput>>["register"]>;
}) {
  return (
    <div className="flex flex-col gap-phi-8">
      <label htmlFor={id} className="text-dense font-medium">
        {label}
      </label>
      <PasswordInput id={id} autoComplete={autoComplete} aria-invalid={Boolean(error)} {...registration} />
      {error ? <p className="text-dense text-error-fg">{error}</p> : null}
    </div>
  );
}
