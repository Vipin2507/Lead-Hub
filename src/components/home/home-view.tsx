"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useCurrentUser } from "@/components/auth/user-provider";
import { CountUp } from "@/components/motion/count-up";
import { EmptyState, ErrorState } from "@/components/states/status-states";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { leadsHref } from "@/lib/analytics/links";
import type { AnalyticsSummary } from "@/lib/analytics/service";
import type { PublicAuditRow } from "@/lib/audit/service";

type SummaryResponse = { data: AnalyticsSummary };
type AuditResponse = { data: PublicAuditRow[] };

const unusedHref = leadsHref([
  { field: "timesExported", op: "is", value: 0 },
  { field: "timesContacted", op: "is", value: 0 },
  { field: "status", op: "in_list", value: ["NEW", "IN_LIST", "EXPORTED"] },
]);

const activityLabels: Record<string, string> = {
  LOGIN_SUCCESS: "Signed in",
  LOGIN_FAILED: "Sign-in failed",
  LOGIN_RATE_LIMITED: "Sign-in rate limited",
  PROFILE_UPDATED: "Profile updated",
  PASSWORD_CHANGED: "Password changed",
  USER_CREATED: "User created",
  USER_UPDATED: "User updated",
  USER_DEACTIVATED: "User deactivated",
  USER_REACTIVATED: "User reactivated",
  USER_PASSWORD_RESET: "Password reset",
  IMPORT_UPLOADED: "Import uploaded",
  IMPORT_COMMITTED: "Import committed",
  IMPORT_UNDONE: "Import undone",
  EXPORT_CREATED: "Export created",
  LEAD_CREATED: "Lead created",
  LEAD_UPDATED: "Lead updated",
  LEAD_ARCHIVED: "Lead archived",
  LEAD_RESTORED: "Lead restored",
  LEAD_PURGED: "Lead purged",
  LEAD_CONTACTED: "Lead contacted",
  LEAD_MERGED: "Leads merged",
  DUPLICATE_DISMISSED: "Duplicate dismissed",
  STATUS_IMPORTED: "Statuses imported",
  LIST_CREATED: "List created",
  LIST_UPDATED: "List updated",
  LIST_ARCHIVED: "List archived",
  LIST_MEMBERS_ADDED: "List members added",
  LIST_MEMBERS_REMOVED: "List members removed",
  LIST_SPLIT: "List split",
  LIST_COMBINED: "Lists combined",
  TEMPLATE_CREATED: "Template created",
  TEMPLATE_UPDATED: "Template updated",
  TEMPLATE_DELETED: "Template deleted",
  SUPPRESSION_ADDED: "Suppression added",
  SUPPRESSION_REMOVED: "Suppression removed",
  SETTING_UPDATED: "Setting updated",
};

function activityLabel(action: string): string {
  return activityLabels[action] ?? action.replaceAll("_", " ").toLowerCase();
}

function relativeTime(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) {
    return "Just now";
  }
  if (minutes < 60) {
    return `${minutes}m ago`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 24) {
    return `${hours}h ago`;
  }
  return new Date(iso).toLocaleDateString();
}

function useMounted(): boolean {
  return useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
}

function RelativeTime({ iso }: { iso: string }) {
  const mounted = useMounted();

  return (
    <time className="shrink-0 text-[12px] text-text-muted" dateTime={iso}>
      {mounted ? relativeTime(iso) : ""}
    </time>
  );
}

function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

async function fetchSummary(): Promise<SummaryResponse> {
  const response = await fetch("/api/analytics/summary");
  if (!response.ok) {
    throw new Error("Could not load overview metrics.");
  }
  return (await response.json()) as SummaryResponse;
}

async function fetchRecent(): Promise<AuditResponse> {
  const response = await fetch("/api/admin/audit?page=1&pageSize=6");
  if (!response.ok) {
    throw new Error("Could not load recent activity.");
  }
  return (await response.json()) as AuditResponse;
}

export function HomeView() {
  const user = useCurrentUser();
  const summaryQuery = useQuery({ queryKey: ["overview-summary"], queryFn: fetchSummary });
  const activityQuery = useQuery({ queryKey: ["overview-activity"], queryFn: fetchRecent });

  const shortcuts = [
    { href: unusedHref, label: "Work unused leads", primary: true },
    { href: "/import", label: "Import", primary: false },
    { href: "/leads", label: "Leads", primary: false },
    { href: "/lists", label: "Lists", primary: false },
    { href: "/exports", label: "Exports", primary: false },
    { href: "/duplicates", label: "Duplicates", primary: false },
    { href: "/analytics", label: "Analytics", primary: false },
    { href: "/admin/audit", label: "Audit", primary: false },
    ...(user.role === "ADMIN"
      ? [
          { href: "/admin", label: "Team", primary: false },
          { href: "/admin/templates", label: "Templates", primary: false },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-phi-13">
      <header className="flex flex-col gap-phi-8 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-phi-4">
          <p className="text-dense font-medium text-link">Overview</p>
          <h1 className="text-subheading font-medium tracking-tight">Lead operations</h1>
          <p className="text-dense text-text-muted">
            Signed in as {user.name}. Last 30 days of pipeline, quality, and activity.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="inline-flex h-8 w-fit items-center rounded-control bg-action px-phi-8 text-dense font-medium text-on-action hover:bg-action-hover"
        >
          Open dashboard
        </Link>
      </header>

      {summaryQuery.isLoading ? (
        <div className="flex flex-col gap-phi-13">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : null}
      {summaryQuery.isError ? <ErrorState /> : null}

      {summaryQuery.data ? (
        <OverviewBody summary={summaryQuery.data.data} shortcuts={shortcuts} />
      ) : null}

      <div className="grid items-start gap-phi-13 lg:grid-cols-[minmax(0,1fr)_18rem]">
        {summaryQuery.data ? <QualityPanel quality={summaryQuery.data.data.quality} /> : <Skeleton className="h-40 w-full" />}
        <Card className="flex max-h-[22rem] flex-col">
          <CardHeader className="flex-row items-center justify-between gap-phi-8 p-phi-13">
            <CardTitle className="text-body">Recent activity</CardTitle>
            <Link href="/admin/audit" className="text-dense text-link hover:underline">
              Audit log
            </Link>
          </CardHeader>
          <CardBody className="min-h-0 flex-1 overflow-auto px-phi-13 pb-phi-13">
            {activityQuery.isLoading ? <Skeleton className="h-32 w-full" /> : null}
            {activityQuery.isError ? <ErrorState /> : null}
            {activityQuery.data && activityQuery.data.data.length === 0 ? (
              <p className="text-dense text-text-muted">No activity recorded yet.</p>
            ) : null}
            {activityQuery.data && activityQuery.data.data.length > 0 ? (
              <ul className="flex flex-col">
                {activityQuery.data.data.map((item) => (
                  <li key={item.id} className="border-b border-border py-phi-8 last:border-b-0">
                    <div className="flex items-baseline justify-between gap-phi-8">
                      <p className="text-dense font-medium">{activityLabel(item.action)}</p>
                      <RelativeTime iso={item.createdAt} />
                    </div>
                    <p className="truncate text-[12px] text-text-muted">{item.actorName}</p>
                  </li>
                ))}
              </ul>
            ) : null}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function OverviewBody({
  summary,
  shortcuts,
}: {
  summary: AnalyticsSummary;
  shortcuts: { href: string; label: string; primary: boolean }[];
}) {
  const unusedShare = summary.kpis.total === 0 ? 0 : summary.kpis.unused / summary.kpis.total;
  const contactedShare = summary.kpis.total === 0 ? 0 : summary.kpis.contacted / summary.kpis.total;
  const kpis = [
    { label: "Total", value: summary.kpis.total, href: leadsHref([{ field: "createdAt", op: "custom_range", value: summary.range }]) },
    { label: "New", value: summary.kpis.new, href: leadsHref([{ field: "status", op: "is", value: "NEW" }]) },
    { label: "Unused", value: summary.kpis.unused, href: unusedHref },
    { label: "Exported", value: summary.kpis.exported, href: leadsHref([{ field: "timesExported", op: "is_not", value: 0 }]) },
    { label: "Contacted", value: summary.kpis.contacted, href: leadsHref([{ field: "timesContacted", op: "is_not", value: 0 }]) },
    {
      label: "Replied",
      value: summary.kpis.replied,
      href: leadsHref([{ field: "status", op: "in_list", value: ["REPLIED", "INTERESTED", "NOT_INTERESTED"] }]),
    },
    { label: "Interested", value: summary.kpis.interested, href: leadsHref([{ field: "status", op: "is", value: "INTERESTED" }]) },
    { label: "Bounce rate", value: percent(summary.kpis.bounceRate), href: leadsHref([{ field: "status", op: "is", value: "BOUNCED" }]) },
    {
      label: "Reply rate",
      value: percent(summary.kpis.replyRate),
      href: leadsHref([{ field: "status", op: "in_list", value: ["REPLIED", "INTERESTED", "NOT_INTERESTED"] }]),
    },
  ];

  if (summary.kpis.total === 0) {
    return (
      <EmptyState
        title="No leads in the last 30 days"
        description="Import a spreadsheet or add a lead, then return here to work the unused queue."
        action={
          <Link
            href="/import"
            className="inline-flex h-8 items-center rounded-control bg-action px-phi-8 text-dense font-medium text-on-action hover:bg-action-hover"
          >
            Import leads
          </Link>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-phi-13">
      <div className="overflow-hidden rounded-control border border-border bg-surface-raised">
        <div className="grid grid-cols-3 divide-x divide-y divide-border sm:grid-cols-5 xl:grid-cols-9">
          {kpis.map((item) => {
            const queue = item.label === "Unused" && summary.kpis.unused > 0;
            const idle = typeof item.value === "number" ? item.value === 0 : item.value === "0.0%";
            return (
              <Link
                key={item.label}
                href={item.href}
                className={
                  queue
                    ? "bg-primary-50 px-phi-8 py-phi-8 transition-colors duration-150 hover:bg-primary-100 dark:bg-primary-950 dark:hover:bg-primary-900"
                    : "px-phi-8 py-phi-8 transition-colors duration-150 hover:bg-surface-hover"
                }
              >
                <p className="text-[11px] font-medium uppercase tracking-wide text-text-muted">{item.label}</p>
                <p
                  className={
                    queue
                      ? "text-body font-medium tabular-nums text-primary-900 dark:text-primary-500"
                      : idle
                        ? "text-body font-medium tabular-nums text-text-muted"
                        : "text-body font-medium tabular-nums"
                  }
                >
                  {typeof item.value === "number" ? <CountUp value={item.value} /> : item.value}
                </p>
              </Link>
            );
          })}
        </div>
        <div className="flex flex-col gap-phi-8 border-t border-border px-phi-8 py-phi-8">
          <div className="flex flex-wrap gap-x-phi-13 gap-y-phi-4 text-[12px] text-text-muted">
            <span>
              Unused {summary.kpis.unused.toLocaleString()} of {summary.kpis.total.toLocaleString()}
            </span>
            <span>Contacted {summary.kpis.contacted.toLocaleString()}</span>
            <span>Replied {summary.kpis.replied.toLocaleString()}</span>
          </div>
          <div className="flex h-2 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800" aria-hidden="true">
            <span className="bg-action" style={{ width: `${Math.round(unusedShare * 100)}%` }} />
            <span
              className="bg-neutral-800 dark:bg-neutral-200"
              style={{ width: `${Math.round(contactedShare * 100)}%` }}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-phi-8">
        {shortcuts.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className={
              item.primary
                ? "inline-flex h-8 items-center rounded-control bg-action px-phi-8 text-dense font-medium text-on-action hover:bg-action-hover"
                : "inline-flex h-8 items-center rounded-control border border-border bg-surface px-phi-8 text-dense font-medium hover:bg-surface-hover"
            }
          >
            {item.label}
          </Link>
        ))}
      </div>
    </div>
  );
}

function QualityPanel({ quality }: { quality: AnalyticsSummary["quality"] }) {
  const rows = [
    { label: "Missing industry", value: quality.missingIndustry, href: leadsHref([{ field: "industry", op: "empty" }]) },
    { label: "Missing website", value: quality.missingWebsite, href: leadsHref([{ field: "website", op: "empty" }]) },
    { label: "Missing first name", value: quality.missingName, href: leadsHref([{ field: "firstName", op: "empty" }]) },
    {
      label: "Missing designation",
      value: quality.missingDesignation,
      href: leadsHref([{ field: "designation", op: "empty" }]),
    },
    { label: "Duplicate leads", value: quality.duplicates, href: leadsHref([{ field: "duplicate", op: "is", value: "true" }]) },
  ];

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-phi-8 p-phi-13">
        <CardTitle className="text-body">Data quality</CardTitle>
        <Link href="/duplicates" className="text-dense text-link hover:underline">
          Duplicates
        </Link>
      </CardHeader>
      <CardBody className="px-phi-13 pb-phi-13">
        <ul className="grid gap-phi-4 sm:grid-cols-2">
          {rows.map((row) => (
            <li key={row.label}>
              <Link
                href={row.href}
                className="flex items-center justify-between gap-phi-8 rounded-control px-phi-8 py-phi-8 hover:bg-surface-hover"
              >
                <span className="text-dense text-text-muted">{row.label}</span>
                <span className={row.value > 0 ? "text-dense font-medium tabular-nums" : "text-dense tabular-nums text-text-muted"}>
                  {row.value.toLocaleString()}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}
