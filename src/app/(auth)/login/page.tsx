import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Sign in",
};

export default function LoginPage() {
  return (
    <>
      <section className="flex flex-col gap-phi-13">
        <p className="text-dense font-medium text-link">Optivexa Lead Hub</p>
        <h1 className="text-display font-medium tracking-tight">Sign in</h1>
        <p className="max-w-xl text-text-muted">
          Internal access only. An admin creates your account and gives you a temporary password.
        </p>
      </section>
      <section className="rounded-control border border-border bg-surface-raised p-phi-21">
        <Suspense fallback={<Skeleton className="h-40 w-full" />}>
          <LoginForm />
        </Suspense>
      </section>
    </>
  );
}
