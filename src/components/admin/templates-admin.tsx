"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState } from "@/components/states/status-states";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { readApiError } from "@/lib/leads/client";
import type { PublicTemplate } from "@/lib/templates/service";

export function TemplatesAdmin() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["templates"],
    queryFn: async () => {
      const response = await fetch("/api/admin/templates");
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
      return ((await response.json()) as { data: PublicTemplate[] }).data;
    },
  });
  const [srNo, setSrNo] = useState("");
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");

  const create = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/admin/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ srNo, name, subject, body }),
      });
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
    },
    onSuccess: async () => {
      setSrNo("");
      setName("");
      setSubject("");
      setBody("");
      toast.success("Template saved.");
      await queryClient.invalidateQueries({ queryKey: ["templates"] });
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
        <h2 className="text-subheading font-medium">Add template</h2>
        <Input value={srNo} onChange={(event) => setSrNo(event.target.value)} aria-label="Template SR No." placeholder="SR No." />
        <Input value={name} onChange={(event) => setName(event.target.value)} aria-label="Template name" placeholder="Name" />
        <Input value={subject} onChange={(event) => setSubject(event.target.value)} aria-label="Template subject" placeholder="Subject" />
        <textarea
          className="min-h-24 rounded-control border border-border bg-surface px-phi-13 py-phi-8 text-dense"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          aria-label="Template body"
        />
        <div>
          <Button disabled={!srNo.trim() || !name.trim() || create.isPending} onClick={() => create.mutate()}>
            Save template
          </Button>
        </div>
      </section>
      {rows.length === 0 ? (
        <EmptyState title="No templates" description="Add a template so contacted leads can record which message was used." />
      ) : (
        <div className="flex flex-col gap-phi-8">
          {rows.map((row) => (
            <article key={row.id} className="rounded-control border border-border p-phi-13">
              <p className="font-medium">
                {row.srNo} · {row.name}
              </p>
              <p className="text-dense text-text-muted">{row.subject}</p>
              <p className="mt-phi-8 text-dense">{row.body}</p>
              <div className="mt-phi-8 flex gap-phi-8">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    const response = await fetch(`/api/admin/templates/${row.id}`, {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ isActive: !row.isActive }),
                    });
                    if (!response.ok) {
                      toast.error(await readApiError(response));
                      return;
                    }
                    await queryClient.invalidateQueries({ queryKey: ["templates"] });
                  }}
                >
                  {row.isActive ? "Deactivate" : "Activate"}
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={async () => {
                    const response = await fetch(`/api/admin/templates/${row.id}`, { method: "DELETE" });
                    if (!response.ok) {
                      toast.error(await readApiError(response));
                      return;
                    }
                    await queryClient.invalidateQueries({ queryKey: ["templates"] });
                  }}
                >
                  Delete
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
