"use client";

import { useQuery } from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { DateRangeBar } from "@/components/analytics/date-range-bar";
import { EmptyState, ErrorState } from "@/components/states/status-states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { PublicAuditRow } from "@/lib/audit/service";

type AuditResponse = {
  data: PublicAuditRow[];
  meta: { total: number; page: number; pageSize: number };
};

async function fetchAudit(search: string): Promise<AuditResponse> {
  const response = await fetch(`/api/admin/audit${search}`);
  if (!response.ok) {
    throw new Error("Could not load the audit log.");
  }
  return (await response.json()) as AuditResponse;
}

export function AuditWorkspace() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const page = Number(searchParams.get("page") ?? "1") || 1;
  const params = new URLSearchParams();
  params.set("page", String(page));
  params.set("pageSize", "30");
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const action = searchParams.get("action");
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  if (action) params.set("action", action);
  const search = `?${params.toString()}`;

  const query = useQuery({
    queryKey: ["audit", search],
    queryFn: () => fetchAudit(search),
  });

  function replace(next: URLSearchParams) {
    router.replace(`${pathname}?${next.toString()}`);
  }

  if (query.isLoading) {
    return <Skeleton className="h-40 w-full" />;
  }
  if (query.isError || !query.data) {
    return <ErrorState />;
  }

  const rows = query.data.data;
  const total = query.data.meta.total;
  const pageCount = Math.max(1, Math.ceil(total / query.data.meta.pageSize));

  return (
    <div className="flex flex-col gap-phi-21">
      <div className="flex flex-col gap-phi-13 lg:flex-row lg:items-end">
        <DateRangeBar
          from={from ?? ""}
          to={to ?? ""}
          onChange={(range) => {
            const next = new URLSearchParams(searchParams.toString());
            next.set("from", range.from);
            next.set("to", range.to);
            next.set("page", "1");
            replace(next);
          }}
        />
        <form
          className="flex items-end gap-phi-8"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const next = new URLSearchParams(searchParams.toString());
            const value = String(data.get("action") ?? "").trim();
            if (value) {
              next.set("action", value);
            } else {
              next.delete("action");
            }
            next.set("page", "1");
            replace(next);
          }}
        >
          <label className="flex flex-col gap-phi-4 text-dense">
            Action
            <Input name="action" defaultValue={action ?? ""} placeholder="LEAD_CREATED" />
          </label>
          <Button type="submit" variant="secondary">
            Filter
          </Button>
        </form>
      </div>

      {rows.length === 0 ? (
        <EmptyState title="No audit rows" description="No activity matches this range." />
      ) : (
        <div className="overflow-x-auto rounded-control border border-border">
          <table className="w-full text-left text-dense">
            <thead className="bg-surface-raised">
              <tr className="border-b border-border text-text-muted">
                <th className="px-phi-13 py-phi-8 font-medium">When</th>
                <th className="px-phi-13 py-phi-8 font-medium">Actor</th>
                <th className="px-phi-13 py-phi-8 font-medium">Action</th>
                <th className="px-phi-13 py-phi-8 font-medium">Entity</th>
                <th className="px-phi-13 py-phi-8 font-medium">IP</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-border">
                  <td className="px-phi-13 py-phi-8">{new Date(row.createdAt).toLocaleString()}</td>
                  <td className="px-phi-13 py-phi-8">{row.actorName}</td>
                  <td className="px-phi-13 py-phi-8">{row.action.replaceAll("_", " ")}</td>
                  <td className="px-phi-13 py-phi-8">
                    {row.entity}
                    {row.entityId ? ` · ${row.entityId}` : ""}
                  </td>
                  <td className="px-phi-13 py-phi-8">{row.ip ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center gap-phi-8">
        <Button
          variant="secondary"
          disabled={page <= 1}
          onClick={() => {
            const next = new URLSearchParams(searchParams.toString());
            next.set("page", String(page - 1));
            replace(next);
          }}
        >
          Previous
        </Button>
        <p className="text-dense text-text-muted">
          Page {page} of {pageCount} · {total.toLocaleString()} rows
        </p>
        <Button
          variant="secondary"
          disabled={page >= pageCount}
          onClick={() => {
            const next = new URLSearchParams(searchParams.toString());
            next.set("page", String(page + 1));
            replace(next);
          }}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
