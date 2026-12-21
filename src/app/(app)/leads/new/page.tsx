"use client";

import { useRouter } from "next/navigation";
import { LeadForm } from "@/components/leads/lead-form";
import { readApiError } from "@/lib/leads/client";
import type { PublicLead } from "@/lib/leads/service";

export default function NewLeadPage() {
  const router = useRouter();

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-phi-21">
      <header className="flex flex-col gap-phi-8">
        <p className="text-dense font-medium text-link">Leads</p>
        <h1 className="text-heading font-medium tracking-tight">Add lead</h1>
      </header>
      <LeadForm
        submitLabel="Create lead"
        onSubmit={async (values) => {
          const response = await fetch("/api/leads", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(values),
          });
          if (!response.ok) {
            throw new Error(await readApiError(response));
          }
          const payload = (await response.json()) as { data: PublicLead };
          router.push(`/leads/${payload.data.id}`);
        }}
      />
    </div>
  );
}
