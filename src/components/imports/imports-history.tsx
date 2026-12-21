"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState } from "@/components/states/status-states";
import { Skeleton } from "@/components/ui/skeleton";
import { readApiError } from "@/lib/leads/client";

type Batch = {
  id: string;
  fileName: string;
  status: string;
  totalRows: number;
  inserted: number;
  updated: number;
  skipped: number;
  failed: number;
  createdAt: string;
  uploadedBy: string;
};

export function ImportsHistory() {
  const query = useQuery({
    queryKey: ["imports"],
    queryFn: async () => {
      const response = await fetch("/api/imports");
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
      return ((await response.json()) as { data: Batch[] }).data;
    },
  });

  if (query.isLoading) {
    return <Skeleton className="h-40 w-full" />;
  }
  if (query.isError) {
    return <ErrorState />;
  }
  if (!query.data || query.data.length === 0) {
    return (
      <EmptyState
        title="No imports yet"
        description="Upload a spreadsheet to create the first import batch."
        action={
          <Button asChild>
            <Link href="/import">Start an import</Link>
          </Button>
        }
      />
    );
  }

  return (
    <ul className="flex flex-col gap-phi-8">
      {query.data.map((batch) => (
        <li key={batch.id} className="rounded-control border border-border bg-surface-raised p-phi-13">
          <div className="flex flex-wrap items-center justify-between gap-phi-8">
            <div>
              <p className="font-medium">{batch.fileName}</p>
              <p className="text-dense text-text-muted">
                {batch.uploadedBy} · {new Date(batch.createdAt).toLocaleString()}
              </p>
            </div>
            <Badge tone="neutral">{batch.status}</Badge>
          </div>
          <p className="mt-phi-8 text-dense text-text-muted">
            {batch.totalRows} rows · inserted {batch.inserted} · updated {batch.updated} · skipped {batch.skipped} · failed {batch.failed}
          </p>
          <div className="mt-phi-8">
            <Button asChild size="sm" variant="secondary">
              <Link href={`/imports/${batch.id}`}>Open</Link>
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
