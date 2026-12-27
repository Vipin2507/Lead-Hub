"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/states/status-states";
import { Skeleton } from "@/components/ui/skeleton";
import { leadStatusLabels } from "@/lib/analytics/query";
import { readApiError } from "@/lib/leads/client";
import type { PublicLead } from "@/lib/leads/service";

type DetailResponse = {
  data: {
    lead: PublicLead;
    events: { id: string; type: string; note: string | null; actorName: string; occurredAt: string }[];
    lists: { id: string; name: string }[];
    duplicates: Array<
      | { kind: "owned"; id: string; email: string; companyName: string; match: string }
      | { kind: "other-owner"; message: string }
      | { kind: "same-company"; message: string }
    >;
  };
};

async function fetchLead(id: string): Promise<DetailResponse> {
  const response = await fetch(`/api/leads/${id}`);
  if (!response.ok) {
    throw new Error(await readApiError(response));
  }
  return (await response.json()) as DetailResponse;
}

function display(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }
  return String(value);
}

function formatWhen(value: string | null): string {
  return value ? new Date(value).toLocaleString() : "—";
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[12px] text-text-muted">{label}</dt>
      <dd className="break-words text-dense">{value}</dd>
    </div>
  );
}

export function LeadDialog({ leadId, onClose }: { leadId: string | null; onClose: () => void }) {
  const query = useQuery({
    queryKey: ["lead", leadId],
    enabled: Boolean(leadId),
    queryFn: () => fetchLead(leadId ?? ""),
  });
  const lead = query.data?.data.lead;

  return (
    <Dialog.Root open={Boolean(leadId)} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-neutral-950/50" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[min(88dvh,760px)] w-[min(720px,calc(100vw-26px))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-control border border-border bg-surface-raised shadow-float">
          <div className="flex items-start justify-between gap-phi-8 border-b border-border px-phi-21 py-phi-13">
            <div className="min-w-0">
              <Dialog.Title className="truncate text-subheading font-medium">
                {lead?.companyName ?? "Lead details"}
              </Dialog.Title>
              <Dialog.Description className="truncate text-dense text-text-muted">
                {lead?.email ?? "Loading the full lead record."}
              </Dialog.Description>
            </div>
            <Dialog.Close
              className="grid size-8 shrink-0 place-items-center rounded-control text-text-muted hover:bg-surface-hover"
              aria-label="Close"
            >
              <X className="size-4" />
            </Dialog.Close>
          </div>

          <div className="overflow-auto px-phi-21 py-phi-13">
            {query.isLoading ? <Skeleton className="h-40 w-full" /> : null}
            {query.isError ? <ErrorState /> : null}
            {lead && query.data ? (
              <div className="flex flex-col gap-phi-21">
                <div className="flex flex-wrap items-center gap-phi-8">
                  <Badge tone="neutral">{leadStatusLabels[lead.status]}</Badge>
                  <p className="text-dense text-text-muted">Owner: {lead.ownerName}</p>
                </div>
                <dl className="grid gap-phi-13 sm:grid-cols-2">
                  <Field label="First name" value={display(lead.firstName)} />
                  <Field label="Last name" value={display(lead.lastName)} />
                  <Field label="Company" value={lead.companyName} />
                  <Field label="Email" value={lead.email} />
                  <Field label="Industry" value={display(lead.industry)} />
                  <Field label="Website" value={display(lead.website)} />
                  <Field label="Employees" value={display(lead.employeeCountRaw)} />
                  <Field label="POC" value={display(lead.poc)} />
                  <Field label="Designation" value={display(lead.designation)} />
                  <Field label="POC LinkedIn" value={display(lead.pocLinkedin)} />
                  <Field label="Company LinkedIn" value={display(lead.companyLinkedin)} />
                  <Field label="Template" value={display(lead.templateSrNo)} />
                  <Field label="Times contacted" value={String(lead.timesContacted)} />
                  <Field label="Times exported" value={String(lead.timesExported)} />
                  <Field label="Last contacted" value={formatWhen(lead.lastContactedAt)} />
                  <Field label="Last exported" value={formatWhen(lead.lastExportedAt)} />
                  <Field label="Created" value={formatWhen(lead.createdAt)} />
                  <Field label="Updated" value={formatWhen(lead.updatedAt)} />
                </dl>
                <div className="grid gap-phi-13 sm:grid-cols-2">
                  <div>
                    <p className="text-[12px] text-text-muted">Gaps and findings</p>
                    <p className="mt-phi-4 whitespace-pre-wrap text-dense">{display(lead.gapsFindings)}</p>
                  </div>
                  <div>
                    <p className="text-[12px] text-text-muted">Possible solutions</p>
                    <p className="mt-phi-4 whitespace-pre-wrap text-dense">{display(lead.possibleSolutions)}</p>
                  </div>
                </div>
                <div>
                  <p className="text-[12px] text-text-muted">Lists</p>
                  {query.data.data.lists.length === 0 ? (
                    <p className="mt-phi-4 text-dense text-text-muted">This lead is not in a list yet.</p>
                  ) : (
                    <ul className="mt-phi-4 flex flex-col gap-phi-4 text-dense">
                      {query.data.data.lists.map((list) => (
                        <li key={list.id}>
                          <Link href={`/lists/${list.id}`} className="text-link hover:underline">
                            {list.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div>
                  <p className="text-[12px] text-text-muted">Timeline</p>
                  {query.data.data.events.length === 0 ? (
                    <p className="mt-phi-4 text-dense text-text-muted">No events yet.</p>
                  ) : (
                    <ul className="mt-phi-4 flex flex-col gap-phi-8 text-dense">
                      {query.data.data.events.map((event) => (
                        <li key={event.id}>
                          <p className="font-medium">{event.type.replaceAll("_", " ")}</p>
                          <p className="text-text-muted">
                            {event.actorName} · {new Date(event.occurredAt).toLocaleString()}
                            {event.note ? ` · ${event.note}` : ""}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ) : null}
          </div>

          <div className="flex justify-end gap-phi-8 border-t border-border px-phi-21 py-phi-13">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            {lead ? (
              <Button asChild>
                <Link href={`/leads/${lead.id}`}>Open lead</Link>
              </Button>
            ) : null}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
