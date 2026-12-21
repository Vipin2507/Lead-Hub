"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState } from "@/components/states/status-states";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { readApiError } from "@/lib/leads/client";
import type { PublicLead } from "@/lib/leads/service";
import type { PublicList } from "@/lib/lists/service";
import { leadStatuses } from "@/lib/schemas/lead";

export function ListDetail({ listId }: { listId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [parts, setParts] = useState("5");
  const listQuery = useQuery({
    queryKey: ["list", listId],
    queryFn: async () => {
      const response = await fetch(`/api/lists/${listId}`);
      if (response.status === 404) {
        throw new Error("not_found");
      }
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
      return ((await response.json()) as { data: PublicList }).data;
    },
  });
  const leadsQuery = useQuery({
    queryKey: ["leads", "list", listId],
    queryFn: async () => {
      const response = await fetch(`/api/leads?listId=${listId}&pageSize=50`);
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
      return (await response.json()) as { data: PublicLead[]; meta: { total: number } };
    },
  });

  const split = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/lists/${listId}/split`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parts: Number(parts) }),
      });
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
    },
    onSuccess: async () => {
      toast.success("Split lists created.");
      await queryClient.invalidateQueries({ queryKey: ["lists"] });
      router.push("/lists");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const archive = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/lists/${listId}`, { method: "DELETE" });
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
    },
    onSuccess: () => {
      toast.success("List archived.");
      router.push("/lists");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (listQuery.isLoading) {
    return <Skeleton className="h-40 w-full" />;
  }
  if (listQuery.error instanceof Error && listQuery.error.message === "not_found") {
    return (
      <div className="flex flex-col items-start gap-phi-13">
        <h1 className="text-heading font-medium">List not found</h1>
        <p className="text-text-muted">This list is not available.</p>
        <Button asChild variant="secondary">
          <Link href="/lists">Back to lists</Link>
        </Button>
      </div>
    );
  }
  if (listQuery.isError || !listQuery.data) {
    return <ErrorState />;
  }

  const list = listQuery.data;
  const leads = leadsQuery.data?.data ?? [];

  return (
    <div className="grid items-start gap-phi-21 lg:grid-cols-[minmax(0,61.8fr)_minmax(0,38.2fr)]">
      <div className="flex flex-col gap-phi-21">
        <header className="flex flex-col gap-phi-8">
          <p className="text-dense font-medium text-link">List</p>
          <h1 className="text-heading font-medium tracking-tight">{list.name}</h1>
          <p className="text-text-muted">
            {list.memberCount} lead{list.memberCount === 1 ? "" : "s"} · {list.unusedCount} unused
          </p>
        </header>
        <div className="flex flex-wrap gap-phi-8">
          {leadStatuses.map((status) => (
            <Badge key={status} tone="neutral">
              {status.replaceAll("_", " ")} {list.statusCounts[status]}
            </Badge>
          ))}
        </div>
        {leadsQuery.isLoading ? <Skeleton className="h-40 w-full" /> : null}
        <div className="flex flex-col gap-phi-8">
          {leads.map((lead) => (
            <article key={lead.id} className="rounded-control border border-border p-phi-13">
              <div className="flex items-start justify-between gap-phi-8">
                <div>
                  <p className="font-medium">{lead.companyName}</p>
                  <p className="text-dense text-text-muted">{lead.email}</p>
                </div>
                <Badge tone="neutral">{lead.status.replaceAll("_", " ")}</Badge>
              </div>
              <Button asChild size="sm" variant="ghost">
                <Link href={`/leads/${lead.id}`}>Open lead</Link>
              </Button>
            </article>
          ))}
        </div>
        <Button asChild variant="secondary">
          <Link href={`/leads?listId=${list.id}`}>Open in lead table</Link>
        </Button>
      </div>
      <aside className="flex flex-col gap-phi-13">
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardBody className="flex flex-col gap-phi-8 text-dense">
            <Badge tone="neutral">{list.type === "SMART" ? "Smart list" : "Static list"}</Badge>
            <p>Owner: {list.ownerName}</p>
            <p>{list.description || "No description"}</p>
            {list.type === "SMART" ? (
              <p className="text-text-muted">This list stays in sync with its saved filter.</p>
            ) : null}
          </CardBody>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Random split</CardTitle>
          </CardHeader>
          <CardBody className="flex flex-col gap-phi-8">
            <Input value={parts} onChange={(event) => setParts(event.target.value)} aria-label="Split parts" />
            <Button variant="secondary" onClick={() => split.mutate()} disabled={split.isPending}>
              Split into {parts} lists
            </Button>
          </CardBody>
        </Card>
        <Button
          variant="destructive"
          onClick={() => {
            if (window.confirm("Archive this list?")) {
              archive.mutate();
            }
          }}
        >
          Archive list
        </Button>
      </aside>
    </div>
  );
}
