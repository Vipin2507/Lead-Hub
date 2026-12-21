"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { useCurrentUser } from "@/components/auth/user-provider";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState } from "@/components/states/status-states";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { readApiError } from "@/lib/leads/client";
import type { PublicSuppression } from "@/lib/suppression/service";

export function SuppressionAdmin() {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["suppression"],
    queryFn: async () => {
      const response = await fetch("/api/suppression");
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
      return ((await response.json()) as { data: PublicSuppression[] }).data;
    },
  });
  const [value, setValue] = useState("");
  const [type, setType] = useState<"EMAIL" | "DOMAIN">("EMAIL");
  const [reason, setReason] = useState("");

  const add = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/suppression", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value, type, reason }),
      });
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
    },
    onSuccess: async () => {
      setValue("");
      setReason("");
      toast.success("Suppression added.");
      await queryClient.invalidateQueries({ queryKey: ["suppression"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (query.isLoading) {
    return <Skeleton className="h-40 w-full" />;
  }
  if (query.isError) {
    return <ErrorState />;
  }

  const rows = query.data ?? [];

  return (
    <div className="flex flex-col gap-phi-21">
      <section className="flex flex-col gap-phi-8 rounded-control border border-border p-phi-21">
        <h2 className="text-subheading font-medium">Add suppression</h2>
        <Input value={value} onChange={(event) => setValue(event.target.value)} aria-label="Suppression value" placeholder="Email or domain" />
        <select
          className="h-10 rounded-control border border-border bg-surface px-phi-8 text-dense"
          value={type}
          aria-label="Suppression type"
          onChange={(event) => setType(event.target.value === "DOMAIN" ? "DOMAIN" : "EMAIL")}
        >
          <option value="EMAIL">Email</option>
          <option value="DOMAIN">Domain</option>
        </select>
        <Input value={reason} onChange={(event) => setReason(event.target.value)} aria-label="Suppression reason" placeholder="Reason" />
        <div>
          <Button disabled={!value.trim() || add.isPending} onClick={() => add.mutate()}>
            Add
          </Button>
        </div>
      </section>
      {rows.length === 0 ? (
        <EmptyState title="No suppressions" description="Add an email or domain that must never be exported." />
      ) : (
        <div className="flex flex-col gap-phi-8">
          {rows.map((row) => (
            <article key={row.id} className="flex flex-wrap items-center justify-between gap-phi-8 rounded-control border border-border p-phi-13">
              <div>
                <p className="font-medium">{row.value}</p>
                <p className="text-dense text-text-muted">
                  {row.type} · {row.addedByName}
                  {row.reason ? ` · ${row.reason}` : ""}
                </p>
              </div>
              {user.role === "ADMIN" ? (
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={async () => {
                    const response = await fetch(`/api/suppression/${row.id}`, { method: "DELETE" });
                    if (!response.ok) {
                      toast.error(await readApiError(response));
                      return;
                    }
                    await queryClient.invalidateQueries({ queryKey: ["suppression"] });
                  }}
                >
                  Remove
                </Button>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
