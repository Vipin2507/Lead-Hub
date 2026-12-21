import type { Metadata } from "next";
import { ChangePasswordForm } from "@/components/auth/change-password-form";

export const metadata: Metadata = {
  title: "Change password",
};

export default function ChangePasswordPage() {
  return (
    <>
      <section className="flex flex-col gap-phi-13">
        <p className="text-dense font-medium text-link">Optivexa Lead Hub</p>
        <h1 className="text-heading font-medium tracking-tight">Choose a new password</h1>
        <p className="max-w-xl text-text-muted">
          Temporary passwords must be changed before the rest of Lead Hub opens. Use at least 12
          characters.
        </p>
      </section>
      <section className="rounded-control border border-border bg-surface-raised p-phi-21">
        <ChangePasswordForm />
      </section>
    </>
  );
}
