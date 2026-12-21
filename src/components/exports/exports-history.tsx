"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState } from "@/components/states/status-states";
import { Skeleton } from "@/components/ui/skeleton";
import { readApiError } from "@/lib/leads/client";
import type { PublicExport } from "@/lib/exports/service";

type ExportDetail = PublicExport & {
  leads: { id: string; companyName: string; email: string }[];
};

async function fetchExports(): Promise<PublicExport[]> {
  const response = await fetch("/api/exports");
  if (!response.ok) {
    throw new Error(await readApiError(response));
  }
  return ((await response.json()) as { data: PublicExport[] }).data;
}

export function ExportsHistory() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["exports"], queryFn: fetchExports });
  const [openId, setOpenId] = useState<string | null>(null);
  const [emails, setEmails] = useState("");
  const [status, setStatus] = useState("REPLIED");
  const detail = useQuery({
    queryKey: ["export", openId],
    enabled: Boolean(openId),
    queryFn: async () => {
      const response = await fetch(`/api/exports/${openId}`);
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
      return ((await response.json()) as { data: ExportDetail }).data;
    },
  });

  const statusImport = useMutation({
    mutationFn: async () => {
      const list = emails
        .split(/[\s,;]+/)
        .map((item) => item.trim())
        .filter(Boolean);
      const response = await fetch("/api/leads/status-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emails: list, status }),
      });
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
      return (await response.json()) as { data: { matched: number; requested: number } };
    },
    onSuccess: async (payload) => {
      toast.success(`Updated ${payload.data.matched} of ${payload.data.requested} emails.`);
      setEmails("");
      await queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  async function download(id: string, format: string) {
    const response = await fetch(`/api/exports/${id}/download`);
    if (!response.ok) {
      toast.error(await readApiError(response));
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = format === "CSV" ? "leadhub-export.csv" : "leadhub-export.xlsx";
    link.click();
    URL.revokeObjectURL(url);
  }

  if (query.isLoading) {
    return <Skeleton className="h-40 w-full" />;
  }
  if (query.isError) {
    return <ErrorState />;
  }

  const rows = query.data ?? [];

  return (
    <div className="flex flex-col gap-phi-21">
      {rows.length === 0 ? (
        <EmptyState
          title="No exports yet"
          description="Export leads from the lead table. Each export records who, when, why, and which leads."
        />
      ) : (
        <div className="flex flex-col gap-phi-8">
          {rows.map((row) => (
            <article key={row.id} className="rounded-control border border-border p-phi-13">
              <div className="flex flex-wrap items-start justify-between gap-phi-8">
                <div>
                  <p className="font-medium">{row.purpose}</p>
                  <p className="text-dense text-text-muted">
                    {row.userName} · {new Date(row.createdAt).toLocaleString()} · {row.rowCount} lead
                    {row.rowCount === 1 ? "" : "s"}
                  </p>
                </div>
                <Badge tone="neutral">{row.status}</Badge>
              </div>
              <div className="mt-phi-8 flex flex-wrap gap-phi-8">
                <Button size="sm" variant="secondary" onClick={() => setOpenId(row.id)}>
                  Show leads
                </Button>
                <Button size="sm" variant="secondary" onClick={() => void download(row.id, row.format)}>
                  Download again
                </Button>
              </div>
              {openId === row.id && detail.data ? (
                <ul className="mt-phi-8 flex flex-col gap-phi-4 text-dense">
                  {detail.data.leads.map((lead) => (
                    <li key={lead.id}>
                      {lead.companyName} · {lead.email}
                    </li>
                  ))}
                </ul>
              ) : null}
            </article>
          ))}
        </div>
      )}

      <section className="flex flex-col gap-phi-8 rounded-control border border-border p-phi-21">
        <h2 className="text-subheading font-medium">Update status by email</h2>
        <p className="text-dense text-text-muted">
          Paste emails for replies, interest, bounces, or unsubscribes. Bounces and unsubscribes are added to suppression.
        </p>
        <textarea
          className="min-h-24 rounded-control border border-border bg-surface px-phi-13 py-phi-8 text-dense"
          value={emails}
          onChange={(event) => setEmails(event.target.value)}
          aria-label="Status import emails"
        />
        <select
          className="h-10 rounded-control border border-border bg-surface px-phi-8 text-dense"
          value={status}
          aria-label="Imported status"
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="REPLIED">Replied</option>
          <option value="INTERESTED">Interested</option>
          <option value="NOT_INTERESTED">Not interested</option>
          <option value="BOUNCED">Bounced</option>
          <option value="UNSUBSCRIBED">Unsubscribed</option>
        </select>
        <div>
          <Button disabled={!emails.trim() || statusImport.isPending} onClick={() => statusImport.mutate()}>
            Apply status
          </Button>
        </div>
      </section>
    </div>
  );
}
