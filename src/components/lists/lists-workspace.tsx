"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/states/status-states";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { readApiError } from "@/lib/leads/client";
import type { PublicList } from "@/lib/lists/service";
import { leadStatuses } from "@/lib/schemas/lead";

async function fetchLists(): Promise<PublicList[]> {
  const response = await fetch("/api/lists");
  if (!response.ok) {
    throw new Error(await readApiError(response));
  }
  return ((await response.json()) as { data: PublicList[] }).data;
}

export function ListsWorkspace() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["lists"], queryFn: fetchLists });
  const [name, setName] = useState("");
  const [leftId, setLeftId] = useState("");
  const [rightId, setRightId] = useState("");
  const [operation, setOperation] = useState<"union" | "intersect" | "subtract">("union");

  const combine = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/lists/combine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, operation, leftId, rightId }),
      });
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
    },
    onSuccess: async () => {
      setName("");
      toast.success("Combined list created.");
      await queryClient.invalidateQueries({ queryKey: ["lists"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (query.isLoading) {
    return <Skeleton className="h-40 w-full" />;
  }
  if (query.isError) {
    return <ErrorState />;
  }

  const lists = query.data ?? [];

  return (
    <div className="flex flex-col gap-phi-21">
      {lists.length === 0 ? (
        <EmptyState
          title="No lists yet"
          description="Create a list from the leads table, from the current filters, or as a smart list."
          action={
            <Button asChild>
              <Link href="/leads">Open leads</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-phi-13 md:grid-cols-2">
          {lists.map((list) => (
            <Card key={list.id}>
              <CardHeader>
                <div className="flex items-start justify-between gap-phi-8">
                  <CardTitle>{list.name}</CardTitle>
                  <Badge tone="neutral">{list.type === "SMART" ? "Smart" : "Static"}</Badge>
                </div>
              </CardHeader>
              <CardBody className="flex flex-col gap-phi-8 text-dense">
                <p className="text-text-muted">{list.description || "No description"}</p>
                <p>
                  {list.memberCount} lead{list.memberCount === 1 ? "" : "s"} · {list.unusedCount} unused
                </p>
                <p className="text-text-muted">
                  {leadStatuses
                    .filter((status) => list.statusCounts[status] > 0)
                    .map((status) => `${status.replaceAll("_", " ")} ${list.statusCounts[status]}`)
                    .join(" · ") || "No status counts"}
                </p>
                <p className="text-text-muted">Owner: {list.ownerName}</p>
                <Button asChild variant="secondary">
                  <Link href={`/lists/${list.id}`}>Open list</Link>
                </Button>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      {lists.length >= 2 ? (
        <section className="flex flex-col gap-phi-13 rounded-control border border-border p-phi-21">
          <h2 className="text-subheading font-medium">Combine lists</h2>
          <div className="grid gap-phi-8 md:grid-cols-2">
            <Input value={name} onChange={(event) => setName(event.target.value)} aria-label="Combined list name" placeholder="New list name" />
            <select
              className="h-10 rounded-control border border-border bg-surface px-phi-8 text-dense"
              value={operation}
              aria-label="Combine operation"
              onChange={(event) => setOperation(event.target.value as "union" | "intersect" | "subtract")}
            >
              <option value="union">Union</option>
              <option value="intersect">Intersect</option>
              <option value="subtract">Subtract</option>
            </select>
            <select
              className="h-10 rounded-control border border-border bg-surface px-phi-8 text-dense"
              value={leftId}
              aria-label="First list"
              onChange={(event) => setLeftId(event.target.value)}
            >
              <option value="">First list</option>
              {lists.map((list) => (
                <option key={list.id} value={list.id}>
                  {list.name}
                </option>
              ))}
            </select>
            <select
              className="h-10 rounded-control border border-border bg-surface px-phi-8 text-dense"
              value={rightId}
              aria-label="Second list"
              onChange={(event) => setRightId(event.target.value)}
            >
              <option value="">Second list</option>
              {lists.map((list) => (
                <option key={list.id} value={list.id}>
                  {list.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Button
              disabled={!name.trim() || !leftId || !rightId || combine.isPending}
              onClick={() => combine.mutate()}
            >
              Create combined list
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
