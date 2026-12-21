"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useCurrentUser } from "@/components/auth/user-provider";
import { LeadForm } from "@/components/leads/lead-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState } from "@/components/states/status-states";
import { Skeleton } from "@/components/ui/skeleton";
import { readApiError } from "@/lib/leads/client";
import type { PublicLead } from "@/lib/leads/service";
import type { LeadWriteInput } from "@/lib/schemas/lead";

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
  if (response.status === 404) {
    throw new Error("not_found");
  }
  if (!response.ok) {
    throw new Error(await readApiError(response));
  }
  return (await response.json()) as DetailResponse;
}

export function LeadDetail({ leadId }: { leadId: string }) {
  const user = useCurrentUser();
  const router = useRouter();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["lead", leadId], queryFn: () => fetchLead(leadId) });
  const [confirmArchive, setConfirmArchive] = useState(false);
  const owners = useQuery({
    queryKey: ["admin-users"],
    enabled: user.role === "ADMIN",
    queryFn: async () => {
      const response = await fetch("/api/admin/users");
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
      const payload = (await response.json()) as { data: { id: string; name: string; isActive: boolean }[] };
      return payload.data.filter((owner) => owner.isActive);
    },
  });

  const archive = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/leads/${leadId}`, { method: "DELETE" });
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
    },
    onSuccess: () => {
      toast.success("Lead archived.", {
        action:
          user.role === "ADMIN"
            ? {
                label: "Undo",
                onClick: () => {
                  void fetch(`/api/leads/${leadId}/restore`, { method: "POST" }).then(async (response) => {
                    if (!response.ok) {
                      toast.error(await readApiError(response));
                      return;
                    }
                    toast.success("Archive undone.");
                    router.push(`/leads/${leadId}`);
                  });
                },
              }
            : undefined,
      });
      router.push("/leads");
    },
  });

  if (query.isLoading) {
    return <Skeleton className="h-40 w-full" />;
  }
  if (query.error instanceof Error && query.error.message === "not_found") {
    return (
      <div className="flex flex-col items-start gap-phi-13">
        <h1 className="text-heading font-medium">Lead not found</h1>
        <p className="text-text-muted">This lead is not available.</p>
        <Button asChild variant="secondary">
          <Link href="/leads">Back to leads</Link>
        </Button>
      </div>
    );
  }
  if (query.isError || !query.data) {
    return <ErrorState />;
  }

  const { lead, events, lists, duplicates } = query.data.data;

  return (
    <div className="grid items-start gap-phi-21 lg:grid-cols-[minmax(0,61.8fr)_minmax(0,38.2fr)]">
      <div className="flex flex-col gap-phi-21">
        <header className="flex flex-col gap-phi-8">
          <p className="text-dense font-medium text-link">Lead</p>
          <h1 className="text-heading font-medium tracking-tight">{lead.companyName}</h1>
          <p className="text-text-muted">{lead.email}</p>
        </header>
        <LeadForm
          initial={lead}
          submitLabel="Save lead"
          onSubmit={async (values: LeadWriteInput) => {
            const response = await fetch(`/api/leads/${lead.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(values),
            });
            if (!response.ok) {
              throw new Error(await readApiError(response));
            }
            await queryClient.invalidateQueries({ queryKey: ["lead", lead.id] });
            await queryClient.invalidateQueries({ queryKey: ["leads"] });
            toast.success("Lead saved.");
          }}
        />
      </div>
      <aside className="flex flex-col gap-phi-13">
        <Card>
          <CardHeader>
            <CardTitle>Record</CardTitle>
          </CardHeader>
          <CardBody className="flex flex-col gap-phi-8 text-dense">
            <Badge tone="neutral">{lead.status.replaceAll("_", " ")}</Badge>
            <p>Owner: {lead.ownerName}</p>
            {user.role === "ADMIN" && owners.data ? (
              <label className="flex flex-col gap-phi-8">
                Reassign
                <select
                  className="h-10 rounded-control border border-border bg-surface px-phi-8"
                  value={lead.ownerId}
                  onChange={async (event) => {
                    const response = await fetch(`/api/leads/${lead.id}`, {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ ownerId: event.target.value }),
                    });
                    if (!response.ok) {
                      toast.error(await readApiError(response));
                      return;
                    }
                    await queryClient.invalidateQueries({ queryKey: ["lead", lead.id] });
                    await queryClient.invalidateQueries({ queryKey: ["leads"] });
                  }}
                >
                  {owners.data.map((owner) => (
                    <option key={owner.id} value={owner.id}>
                      {owner.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <p>Exported: {lead.timesExported}</p>
            <p>Contacted: {lead.timesContacted}</p>
            {lead.archivedAt && user.role === "ADMIN" ? (
              <Button
                variant="secondary"
                onClick={async () => {
                  const response = await fetch(`/api/leads/${lead.id}/restore`, { method: "POST" });
                  if (!response.ok) {
                    toast.error(await readApiError(response));
                    return;
                  }
                  await queryClient.invalidateQueries({ queryKey: ["lead", lead.id] });
                }}
              >
                Restore
              </Button>
            ) : confirmArchive ? (
              <div className="flex flex-col gap-phi-8">
                <p>Archive this lead?</p>
                <Button variant="destructive" onClick={() => archive.mutate()}>
                  Archive
                </Button>
                <Button variant="ghost" onClick={() => setConfirmArchive(false)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <Button variant="destructive" onClick={() => setConfirmArchive(true)}>
                Archive
              </Button>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Timeline</CardTitle>
          </CardHeader>
          <CardBody>
            {events.length === 0 ? (
              <p className="text-text-muted">No events yet.</p>
            ) : (
              <ul className="flex flex-col gap-phi-8 text-dense">
                {events.map((event) => (
                  <li key={event.id}>
                    <p className="font-medium">{event.type.replaceAll("_", " ")}</p>
                    <p className="text-text-muted">
                      {event.actorName} · {new Date(event.occurredAt).toLocaleString()}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Lists</CardTitle>
          </CardHeader>
          <CardBody>
            {lists.length === 0 ? (
              <p className="text-text-muted">This lead is not in a list yet.</p>
            ) : (
              <ul className="flex flex-col gap-phi-8 text-dense">
                {lists.map((list) => (
                  <li key={list.id}>
                    <Link href={`/lists/${list.id}`} className="text-link hover:underline">
                      {list.name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Duplicates</CardTitle>
          </CardHeader>
          <CardBody className="flex flex-col gap-phi-8 text-dense">
            {duplicates.length === 0 ? <p className="text-text-muted">No duplicate found for this lead.</p> : null}
            {duplicates.map((item) => (
              <p key={item.kind + ("message" in item ? item.message : item.id)}>
                {item.kind === "owned" ? (
                  <Link href={`/leads/${item.id}`} className="text-link hover:underline">
                    {item.companyName} · {item.email} · {item.match}
                  </Link>
                ) : (
                  item.message
                )}
              </p>
            ))}
            <Link href="/duplicates" className="text-link hover:underline">
              Open duplicates
            </Link>
          </CardBody>
        </Card>
      </aside>
    </div>
  );
}
