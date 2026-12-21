"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState } from "@/components/states/status-states";
import { Skeleton } from "@/components/ui/skeleton";
import { readApiError } from "@/lib/leads/client";

type Detail = {
  batch: {
    id: string;
    fileName: string;
    status: string;
    totalRows: number;
    processedRows: number;
    inserted: number;
    updated: number;
    skipped: number;
    failed: number;
    errorMessage: string | null;
  };
};

export function ImportSummary({ batchId }: { batchId: string }) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["import", batchId],
    queryFn: async () => {
      const response = await fetch(`/api/imports/${batchId}`);
      if (response.status === 404) {
        throw new Error("not_found");
      }
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
      return ((await response.json()) as { data: Detail }).data;
    },
    refetchInterval: (current) => {
      const status = current.state.data?.batch.status;
      return status === "QUEUED" || status === "RUNNING" ? 1000 : false;
    },
  });

  const undo = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/imports/${batchId}/undo`, { method: "POST" });
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
    },
    onSuccess: async () => {
      toast.success("Import undone.");
      await queryClient.invalidateQueries({ queryKey: ["import", batchId] });
      await queryClient.invalidateQueries({ queryKey: ["imports"] });
      await queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "The import could not be undone."),
  });

  if (query.isLoading) {
    return <Skeleton className="h-40 w-full" />;
  }
  if (query.error instanceof Error && query.error.message === "not_found") {
    return <ErrorState />;
  }
  if (query.isError || !query.data) {
    return <ErrorState />;
  }

  const batch = query.data.batch;
  const reconciled = batch.inserted + batch.updated + batch.skipped + batch.failed === batch.totalRows;

  return (
    <div className="grid items-start gap-phi-21 lg:grid-cols-[minmax(0,61.8fr)_minmax(0,38.2fr)]">
      <section className="flex flex-col gap-phi-13">
        <p className="text-dense font-medium text-link">Import</p>
        <h1 className="text-heading font-medium tracking-tight">{batch.fileName}</h1>
        <p className="text-text-muted">{batch.status}</p>
        <div className="h-2 overflow-hidden rounded-full bg-surface-hover">
          <div
            className="h-full bg-action"
            style={{ width: `${batch.totalRows === 0 ? 0 : Math.min(100, Math.round((batch.processedRows / Math.max(batch.totalRows, 1)) * 100))}%` }}
          />
        </div>
        {batch.errorMessage ? <p className="text-error-fg">{batch.errorMessage}</p> : null}
        <p>
          Inserted {batch.inserted}, updated {batch.updated}, skipped {batch.skipped}, failed {batch.failed}.
          {batch.status === "COMPLETED" && reconciled ? " Totals reconcile." : ""}
        </p>
      </section>
      <Card>
        <CardHeader>
          <CardTitle>Actions</CardTitle>
        </CardHeader>
        <CardBody className="flex flex-col gap-phi-8">
          {batch.failed > 0 ? (
            <Button
              variant="secondary"
              onClick={async () => {
                const response = await fetch(`/api/imports/${batch.id}/failed`);
                if (!response.ok) {
                  toast.error(await readApiError(response));
                  return;
                }
                const blob = await response.blob();
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = url;
                link.download = `failed-${batch.fileName}.xlsx`;
                link.click();
                URL.revokeObjectURL(url);
              }}
            >
              Download failed rows
            </Button>
          ) : null}
          {batch.status === "COMPLETED" ? (
            <Button variant="destructive" onClick={() => undo.mutate()} disabled={undo.isPending}>
              Undo import
            </Button>
          ) : null}
          <Button asChild variant="ghost">
            <Link href="/imports">Back to history</Link>
          </Button>
        </CardBody>
      </Card>
    </div>
  );
}
