"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { loginSchema, type LoginInput } from "@/lib/schemas/auth";

const messages: Record<string, string> = {
  rate_limited: "Too many attempts. Try again in 15 minutes.",
  inactive: "This account is deactivated.",
  credentials: "Email or password is incorrect.",
};

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: LoginInput) {
    setFormError(null);
    const result = await signIn("credentials", {
      email: values.email,
      password: values.password,
      redirect: false,
    });

    if (!result || result.error) {
      const code = result?.code ?? "credentials";
      setFormError(messages[code] ?? messages.credentials);
      return;
    }

    const next = searchParams.get("next");
    router.push(next && next.startsWith("/") ? next : "/");
    router.refresh();
  }

  return (
    <form className="flex flex-col gap-phi-13" onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <div className="flex flex-col gap-phi-8">
        <label htmlFor="email" className="text-dense font-medium">
          Email
        </label>
        <Input
          id="email"
          type="email"
          autoComplete="username"
          aria-invalid={Boolean(form.formState.errors.email)}
          {...form.register("email")}
        />
        {form.formState.errors.email ? (
          <p className="text-dense text-error-fg">{form.formState.errors.email.message}</p>
        ) : null}
      </div>
      <div className="flex flex-col gap-phi-8">
        <label htmlFor="password" className="text-dense font-medium">
          Password
        </label>
        <PasswordInput
          id="password"
          autoComplete="current-password"
          aria-invalid={Boolean(form.formState.errors.password)}
          {...form.register("password")}
        />
        {form.formState.errors.password ? (
          <p className="text-dense text-error-fg">{form.formState.errors.password.message}</p>
        ) : null}
      </div>
      {formError ? (
        <p role="alert" className="text-dense text-error-fg">
          {formError}
        </p>
      ) : null}
      <Button type="submit" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? "Signing in" : "Sign in"}
      </Button>
    </form>
  );
}
