"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { leadStatuses, leadWriteSchema, type LeadWriteInput } from "@/lib/schemas/lead";
import type { PublicLead } from "@/lib/leads/service";

type DuplicateNotice =
  | { kind: "owned"; id: string; email: string; companyName: string; match: string }
  | { kind: "other-owner"; message: string }
  | { kind: "same-company"; message: string };

const emptyLead: LeadWriteInput = {
  firstName: "",
  lastName: "",
  companyName: "",
  email: "",
  industry: "",
  website: "",
  employeeCountRaw: "",
  gapsFindings: "",
  poc: "",
  designation: "",
  pocLinkedin: "",
  companyLinkedin: "",
  possibleSolutions: "",
  templateSrNo: "",
  status: "NEW",
};

export function LeadForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial?: PublicLead;
  submitLabel: string;
  onSubmit: (values: LeadWriteInput) => Promise<void>;
}) {
  const [notices, setNotices] = useState<DuplicateNotice[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<LeadWriteInput>({
    resolver: zodResolver(leadWriteSchema),
    defaultValues: initial
      ? {
          firstName: initial.firstName ?? "",
          lastName: initial.lastName ?? "",
          companyName: initial.companyName,
          email: initial.email,
          industry: initial.industry ?? "",
          website: initial.website ?? "",
          employeeCountRaw: initial.employeeCountRaw ?? "",
          gapsFindings: initial.gapsFindings ?? "",
          poc: initial.poc ?? "",
          designation: initial.designation ?? "",
          pocLinkedin: initial.pocLinkedin ?? "",
          companyLinkedin: initial.companyLinkedin ?? "",
          possibleSolutions: initial.possibleSolutions ?? "",
          templateSrNo: initial.templateSrNo ?? "",
          status: initial.status,
        }
      : emptyLead,
  });

  async function checkField(field: "email" | "website" | "pocLinkedin" | "companyLinkedin") {
    const values = form.getValues();
    const response = await fetch("/api/leads/check-duplicates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: values.email,
        website: values.website,
        pocLinkedin: values.pocLinkedin,
        companyLinkedin: values.companyLinkedin,
        excludeId: initial?.id,
      }),
    });
    const payload: unknown = await response.json();
    if (!response.ok || !payload || typeof payload !== "object" || !("data" in payload)) {
      return;
    }
    setNotices(payload.data as DuplicateNotice[]);
    void field;
  }

  return (
    <form
      className="flex flex-col gap-phi-21"
      onSubmit={form.handleSubmit(async (values) => {
        setFormError(null);
        try {
          await onSubmit(values);
        } catch (error) {
          setFormError(error instanceof Error ? error.message : "The lead could not be saved.");
        }
      })}
      noValidate
    >
      <FieldGroup title="Person">
        <TextField label="First name" error={form.formState.errors.firstName?.message} {...form.register("firstName")} />
        <TextField label="Last name" error={form.formState.errors.lastName?.message} {...form.register("lastName")} />
        <TextField
          label="Email"
          error={form.formState.errors.email?.message}
          {...form.register("email", { onBlur: () => void checkField("email") })}
        />
        <TextField label="POC" error={form.formState.errors.poc?.message} {...form.register("poc")} />
        <TextField label="Designation" error={form.formState.errors.designation?.message} {...form.register("designation")} />
        <TextField
          label="POC LinkedIn"
          error={form.formState.errors.pocLinkedin?.message}
          {...form.register("pocLinkedin", { onBlur: () => void checkField("pocLinkedin") })}
        />
      </FieldGroup>
      <FieldGroup title="Company">
        <TextField label="Company name" error={form.formState.errors.companyName?.message} {...form.register("companyName")} />
        <TextField
          label="Website"
          error={form.formState.errors.website?.message}
          {...form.register("website", { onBlur: () => void checkField("website") })}
        />
        <TextField label="Industry" error={form.formState.errors.industry?.message} {...form.register("industry")} />
        <TextField
          label="Employee count"
          error={form.formState.errors.employeeCountRaw?.message}
          {...form.register("employeeCountRaw")}
        />
        <TextField
          label="Company LinkedIn"
          error={form.formState.errors.companyLinkedin?.message}
          {...form.register("companyLinkedin", { onBlur: () => void checkField("companyLinkedin") })}
        />
      </FieldGroup>
      <FieldGroup title="Research">
        <AreaField label="Gaps and findings" {...form.register("gapsFindings")} />
        <AreaField label="Possible solutions" {...form.register("possibleSolutions")} />
      </FieldGroup>
      <FieldGroup title="Outreach">
        <TextField label="Template SR No." error={form.formState.errors.templateSrNo?.message} {...form.register("templateSrNo")} />
        <label className="flex flex-col gap-phi-8 text-dense font-medium">
          Status
          <select className="h-10 rounded-control border border-border bg-surface px-phi-13 text-body" {...form.register("status")}>
            {leadStatuses.map((status) => (
              <option key={status} value={status}>
                {status.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
      </FieldGroup>
      {notices.map((notice) => (
        <p key={notice.kind + ("message" in notice ? notice.message : notice.id)} className="text-dense text-text-muted">
          {notice.kind === "owned"
            ? `Already on your leads: ${notice.companyName} (${notice.email}).`
            : notice.message}
        </p>
      ))}
      {formError ? (
        <p role="alert" className="text-dense text-error-fg">
          {formError}
        </p>
      ) : null}
      <Button type="submit" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? "Saving" : submitLabel}
      </Button>
    </form>
  );
}

function FieldGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-phi-13">
      <h2 className="text-subheading font-medium">{title}</h2>
      <div className="grid gap-phi-13 md:grid-cols-2">{children}</div>
    </section>
  );
}

function TextField({
  label,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return (
    <label className="flex flex-col gap-phi-8 text-dense font-medium">
      {label}
      <Input {...props} />
      {error ? <span className="font-normal text-error-fg">{error}</span> : null}
    </label>
  );
}

function AreaField({ label, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  return (
    <label className="flex flex-col gap-phi-8 text-dense font-medium md:col-span-2">
      {label}
      <textarea
        className="min-h-24 rounded-control border border-border bg-surface px-phi-13 py-phi-8 text-body text-text"
        {...props}
      />
    </label>
  );
}
