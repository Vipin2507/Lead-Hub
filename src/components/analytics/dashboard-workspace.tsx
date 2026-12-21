"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { AnalyticsWorkspace } from "@/components/analytics/analytics-workspace";
import { ErrorState } from "@/components/states/status-states";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { PublicAuditRow } from "@/lib/audit/service";

type AuditResponse = { data: PublicAuditRow[] };

async function fetchRecent(): Promise<AuditResponse> {
  const response = await fetch("/api/admin/audit?page=1&pageSize=8");
  if (!response.ok) {
    throw new Error("Could not load recent activity.");
  }
  return (await response.json()) as AuditResponse;
}

export function DashboardWorkspace() {
  const activity = useQuery({ queryKey: ["dashboard-activity"], queryFn: fetchRecent });

  return (
    <div className="grid items-start gap-phi-21 lg:grid-cols-[minmax(0,61.8fr)_minmax(0,38.2fr)]">
      <AnalyticsWorkspace mode="dashboard" />
      <Card>
        <CardHeader>
          <CardTitle>Recent activity</CardTitle>
        </CardHeader>
        <CardBody>
          {activity.isLoading ? <Skeleton className="h-40 w-full" /> : null}
          {activity.isError ? <ErrorState /> : null}
          {activity.data && activity.data.data.length === 0 ? (
            <p className="text-text-muted">No activity recorded yet.</p>
          ) : null}
          {activity.data && activity.data.data.length > 0 ? (
            <ul className="flex flex-col gap-phi-8">
              {activity.data.data.map((item) => (
                <li key={item.id} className="border-b border-border pb-phi-8 text-dense">
                  <p className="font-medium">{item.action.replaceAll("_", " ")}</p>
                  <p className="text-text-muted">
                    {item.actorName} · {new Date(item.createdAt).toLocaleString()}
                  </p>
                </li>
              ))}
            </ul>
          ) : null}
          <Link href="/admin/audit" className="mt-phi-13 inline-block text-dense text-link hover:underline">
            Open the audit log
          </Link>
        </CardBody>
      </Card>
    </div>
  );
}
