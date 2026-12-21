"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/states/status-states";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { readApiError } from "@/lib/leads/client";

export function SettingsAdmin() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const response = await fetch("/api/admin/settings");
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
      return ((await response.json()) as { data: { exportCooldownDays: number } }).data;
    },
  });
  const [days, setDays] = useState<string | null>(null);
  const value = days ?? String(query.data?.exportCooldownDays ?? 30);

  const save = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exportCooldownDays: Number(value) }),
      });
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
    },
    onSuccess: async () => {
      toast.success("Settings saved.");
      await queryClient.invalidateQueries({ queryKey: ["settings"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (query.isLoading) {
    return <Skeleton className="h-40 w-full" />;
  }
  if (query.isError) {
    return <ErrorState />;
  }

  return (
    <section className="flex max-w-md flex-col gap-phi-8 rounded-control border border-border p-phi-21">
      <h2 className="text-subheading font-medium">Export cooldown</h2>
      <p className="text-dense text-text-muted">Leads used within this many days are excluded from export unless an admin overrides with a reason.</p>
      <Input value={value} onChange={(event) => setDays(event.target.value)} aria-label="Cooldown days" />
      <div>
        <Button disabled={save.isPending} onClick={() => save.mutate()}>
          Save settings
        </Button>
      </div>
    </section>
  );
}
