"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { useCurrentUser } from "@/components/auth/user-provider";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { updateProfileSchema, type UpdateProfileInput } from "@/lib/schemas/profile";

export function ProfileForm() {
  const user = useCurrentUser();
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<UpdateProfileInput>({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: { name: user.name },
  });

  async function onSubmit(values: UpdateProfileInput) {
    setFormError(null);
    const response = await fetch("/api/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const payload: unknown = await response.json().catch(() => null);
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
          : "The profile could not be saved.";
      setFormError(message);
      return;
    }
    toast.success("Profile saved.");
    router.refresh();
  }

  return (
    <div className="grid items-start gap-phi-21 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
        </CardHeader>
        <CardBody>
          <form className="flex flex-col gap-phi-13" onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <label className="flex flex-col gap-phi-8 text-dense font-medium" htmlFor="profile-name">
              Name
              <Input id="profile-name" {...form.register("name")} />
              {form.formState.errors.name ? (
                <span className="font-normal text-error-fg">{form.formState.errors.name.message}</span>
              ) : null}
            </label>
            <label className="flex flex-col gap-phi-8 text-dense font-medium" htmlFor="profile-email">
              Email
              <Input id="profile-email" value={user.email} readOnly />
            </label>
            <p className="text-dense text-text-muted">
              Role: {user.role === "ADMIN" ? "Admin" : "Executive"}
            </p>
            {formError ? (
              <p role="alert" className="text-dense text-error-fg">
                {formError}
              </p>
            ) : null}
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Saving" : "Save profile"}
            </Button>
          </form>
        </CardBody>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Password</CardTitle>
        </CardHeader>
        <CardBody>
          <ChangePasswordForm stayOnPage />
        </CardBody>
      </Card>
    </div>
  );
}
