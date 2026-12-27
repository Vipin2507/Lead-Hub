"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  Download,
  Inbox,
  Mail,
  MessageSquare,
  RefreshCw,
  Sparkles,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useSyncExternalStore, type ReactNode } from "react";
import { useCurrentUser } from "@/components/auth/user-provider";
import { TimeseriesChart } from "@/components/analytics/charts";
import {
  DashboardFilters,
  rangeForPreset,
  type DashboardFilterState,
} from "@/components/analytics/dashboard-filters";
import { CountUp } from "@/components/motion/count-up";
import { EmptyState, ErrorState } from "@/components/states/status-states";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { dashboardLeadsHref, type DashboardScope } from "@/lib/analytics/dashboard-links";
import {
  analyticsQueryString,
  isAnalyticsUsage,
  isLeadStatus,
  unknownIndustry,
} from "@/lib/analytics/query";
import type { AnalyticsSummary, TimeseriesPoint } from "@/lib/analytics/service";
import type { PublicAuditRow } from "@/lib/audit/service";
import type { PublicUser } from "@/lib/users";
import { cn } from "@/lib/utils";

type SummaryResponse = { data: AnalyticsSummary };
type SeriesResponse = { data: { range: { from: string; to: string }; points: TimeseriesPoint[] } };
type UsersResponse = { data: PublicUser[] };
type AuditResponse = { data: PublicAuditRow[] };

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
  const label = mounted ? relativeTime(iso) : "";

  return (
    <time
      className="shrink-0 text-[12px] text-text-muted"
      dateTime={iso}
      title={label ? new Date(iso).toLocaleString() : undefined}
    >
      {label}
    </time>
  );
}

async function fetchSummary(search: string): Promise<SummaryResponse> {
  const response = await fetch(`/api/analytics/summary${search}`);
  if (!response.ok) {
    throw new Error("Could not load analytics.");
  }
  return (await response.json()) as SummaryResponse;
}

async function fetchSeries(search: string): Promise<SeriesResponse> {
  const response = await fetch(`/api/analytics/timeseries${search}`);
  if (!response.ok) {
    throw new Error("Could not load the timeseries.");
  }
  return (await response.json()) as SeriesResponse;
}

async function fetchUsers(): Promise<UsersResponse> {
  const response = await fetch("/api/admin/users");
  if (!response.ok) {
    throw new Error("Could not load the team.");
  }
  return (await response.json()) as UsersResponse;
}

async function fetchRecent(): Promise<AuditResponse> {
  const response = await fetch("/api/admin/audit?page=1&pageSize=8");
  if (!response.ok) {
    throw new Error("Could not load recent activity.");
  }
  return (await response.json()) as AuditResponse;
}

function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

function share(part: number, total: number): string {
  if (total <= 0) {
    return "0%";
  }
  return `${Math.round((part / total) * 100)}%`;
}

function readFilters(params: URLSearchParams, fallback: { from: string; to: string }): DashboardFilterState {
  const status = params.get("status") ?? "";
  const usage = params.get("usage") ?? "";
  return {
    from: params.get("from") ?? fallback.from,
    to: params.get("to") ?? fallback.to,
    ownerId: params.get("ownerId") ?? "",
    status: isLeadStatus(status) ? status : "",
    industry: params.get("industry") ?? "",
    usage: isAnalyticsUsage(usage) ? usage : "",
  };
}

function writeParam(params: URLSearchParams, key: string, value: string): void {
  if (value) {
    params.set(key, value);
  } else {
    params.delete(key);
  }
}

function RecentActivity() {
  const activity = useQuery({ queryKey: ["dashboard-activity"], queryFn: fetchRecent });

  return (
    <Card className="flex h-full min-h-[22rem] flex-col shadow-card">
      <CardHeader className="flex-row items-center justify-between gap-phi-8 p-phi-13">
        <CardTitle className="text-body">Recent activity</CardTitle>
        <Link href="/admin/audit" className="text-dense text-link hover:underline">
          Audit log
        </Link>
      </CardHeader>
      <CardBody className="min-h-0 flex-1 overflow-auto px-phi-13 pb-phi-13">
        {activity.isLoading ? <Skeleton className="h-40 w-full" /> : null}
        {activity.isError ? <ErrorState /> : null}
        {activity.data && activity.data.data.length === 0 ? (
          <p className="text-dense text-text-muted">No activity recorded yet.</p>
        ) : null}
        {activity.data && activity.data.data.length > 0 ? (
          <ul className="flex flex-col">
            {activity.data.data.map((item) => (
              <li key={item.id} className="flex gap-phi-8 border-b border-border py-phi-8 last:border-b-0">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-text-muted dark:bg-neutral-800">
                  <UserRound className="size-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-phi-8">
                    <p className="text-dense font-medium">{activityLabel(item.action)}</p>
                    <RelativeTime iso={item.createdAt} />
                  </div>
                  <p className="truncate text-[12px] text-text-muted">{item.actorName}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </CardBody>
    </Card>
  );
}

function KpiCard({
  href,
  label,
  value,
  hint,
  icon,
  accent = false,
  delay,
}: {
  href: string;
  label: string;
  value: number | string;
  hint: string;
  icon: ReactNode;
  accent?: boolean;
  delay: number;
}) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      initial={false}
      animate={reduced ? { opacity: 1, y: 0 } : { opacity: [0, 1], y: [8, 0] }}
      transition={{ duration: reduced ? 0 : 0.35, delay: reduced ? 0 : delay, ease: "easeOut" }}
    >
      <Link
        href={href}
        className={cn(
          "flex h-full flex-col gap-phi-8 rounded-control border p-phi-13 shadow-card transition-[transform,background-color] duration-150 hover:-translate-y-0.5",
          accent
            ? "border-primary-200 bg-primary-50 hover:bg-primary-100 dark:border-primary-900 dark:bg-primary-950 dark:hover:bg-primary-900"
            : "border-border bg-surface-raised hover:bg-surface-hover",
        )}
      >
        <div className="flex items-center justify-between gap-phi-8">
          <p className="text-dense text-text-muted">{label}</p>
          <span
            className={cn(
              "flex size-8 items-center justify-center rounded-control",
              accent ? "bg-action text-on-action" : "bg-neutral-100 text-text dark:bg-neutral-800",
            )}
          >
            {icon}
          </span>
        </div>
        <p
          className={cn(
            "text-subheading font-medium tabular-nums",
            accent ? "text-primary-900 dark:text-primary-500" : "text-text",
          )}
        >
          {typeof value === "number" ? <CountUp value={value} /> : value}
        </p>
        <p className="text-[12px] text-text-muted">{hint}</p>
      </Link>
    </motion.div>
  );
}

export function DashboardWorkspace() {
  const user = useCurrentUser();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const search = analyticsQueryString(searchParams);
  const summaryQuery = useQuery({
    queryKey: ["analytics-summary", search],
    queryFn: () => fetchSummary(search),
  });
  const seriesQuery = useQuery({
    queryKey: ["analytics-series", search],
    queryFn: () => fetchSeries(search),
  });
  const usersQuery = useQuery({
    queryKey: ["admin-users"],
    queryFn: fetchUsers,
    enabled: user.role === "ADMIN",
  });

  function replaceFilters(next: Partial<DashboardFilterState>) {
    const params = new URLSearchParams(searchParams.toString());
    const current = readFilters(params, rangeForPreset("30d"));
    const merged = { ...current, ...next };
    writeParam(params, "from", merged.from);
    writeParam(params, "to", merged.to);
    writeParam(params, "ownerId", merged.ownerId);
    writeParam(params, "status", merged.status);
    writeParam(params, "industry", merged.industry);
    writeParam(params, "usage", merged.usage);
    const encoded = params.toString();
    router.replace(encoded ? `${pathname}?${encoded}` : pathname);
  }

  function clearFilters() {
    const range = rangeForPreset("30d");
    router.replace(`${pathname}?from=${range.from}&to=${range.to}`);
  }

  if (summaryQuery.isLoading || seriesQuery.isLoading) {
    return (
      <div className="flex flex-col gap-phi-13">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-28 w-full" />
        <div className="grid gap-phi-13 sm:grid-cols-2 xl:grid-cols-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  if (summaryQuery.isError || seriesQuery.isError || !summaryQuery.data || !seriesQuery.data) {
    return <ErrorState />;
  }

  const summary = summaryQuery.data.data;
  const series = seriesQuery.data.data;
  const filters = readFilters(searchParams, summary.range);
  const scope: DashboardScope = {
    from: filters.from,
    to: filters.to,
    ownerId: filters.ownerId || undefined,
    status: filters.status || undefined,
    industry: filters.industry || undefined,
    usage: filters.usage || undefined,
  };
  const unusedHref = dashboardLeadsHref(scope, [
    { field: "timesExported", op: "is", value: 0 },
    { field: "timesContacted", op: "is", value: 0 },
    { field: "status", op: "in_list", value: ["NEW", "IN_LIST", "EXPORTED"] },
  ]);
  const unusedShare = summary.kpis.total === 0 ? 0 : summary.kpis.unused / summary.kpis.total;
  const inProgressShare = summary.kpis.total === 0 ? 0 : summary.kpis.inProgress / summary.kpis.total;
  const contactedShare = summary.kpis.total === 0 ? 0 : summary.kpis.contacted / summary.kpis.total;
  const repliedShare = summary.kpis.total === 0 ? 0 : summary.kpis.replied / summary.kpis.total;
  const remainderShare = Math.max(0, 1 - unusedShare - inProgressShare - contactedShare);
  const industryMax = summary.industry.reduce((highest, row) => Math.max(highest, row.count), 0);

  const kpis = [
    {
      label: "Total",
      value: summary.kpis.total,
      hint: "Leads in this view",
      href: dashboardLeadsHref(scope),
      icon: <Inbox className="size-4" aria-hidden="true" />,
    },
    {
      label: "New",
      value: summary.kpis.new,
      hint: `${share(summary.kpis.new, summary.kpis.total)} of total`,
      href: dashboardLeadsHref(scope, [{ field: "status", op: "is", value: "NEW" }]),
      icon: <Sparkles className="size-4" aria-hidden="true" />,
    },
    {
      label: "Unused",
      value: summary.kpis.unused,
      hint: "Ready for outreach",
      href: unusedHref,
      icon: <Mail className="size-4" aria-hidden="true" />,
      accent: summary.kpis.unused > 0,
    },
    {
      label: "Exported",
      value: summary.kpis.exported,
      hint: `${share(summary.kpis.exported, summary.kpis.total)} of total`,
      href: dashboardLeadsHref(scope, [{ field: "timesExported", op: "is_not", value: 0 }]),
      icon: <Download className="size-4" aria-hidden="true" />,
    },
    {
      label: "Contacted",
      value: summary.kpis.contacted,
      hint: `${share(summary.kpis.contacted, summary.kpis.total)} of total`,
      href: dashboardLeadsHref(scope, [{ field: "timesContacted", op: "is_not", value: 0 }]),
      icon: <MessageSquare className="size-4" aria-hidden="true" />,
    },
    {
      label: "Replied",
      value: summary.kpis.replied,
      hint: `${share(summary.kpis.replied, summary.kpis.total)} of total`,
      href: dashboardLeadsHref(scope, [
        { field: "status", op: "in_list", value: ["REPLIED", "INTERESTED", "NOT_INTERESTED"] },
      ]),
      icon: <ArrowUpRight className="size-4" aria-hidden="true" />,
    },
    {
      label: "Bounce rate",
      value: percent(summary.kpis.bounceRate),
      hint: `${summary.kpis.bounced.toLocaleString()} bounced`,
      href: dashboardLeadsHref(scope, [{ field: "status", op: "is", value: "BOUNCED" }]),
      icon: <TriangleAlert className="size-4" aria-hidden="true" />,
    },
    {
      label: "Reply rate",
      value: percent(summary.kpis.replyRate),
      hint: "Replied divided by contacted",
      href: dashboardLeadsHref(scope, [
        { field: "status", op: "in_list", value: ["REPLIED", "INTERESTED", "NOT_INTERESTED"] },
      ]),
      icon: <MessageSquare className="size-4" aria-hidden="true" />,
    },
  ];

  return (
    <div className="flex flex-col gap-phi-21">
      <header className="flex flex-col gap-phi-13 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-phi-4">
          <p className="text-dense font-medium text-link">Dashboard</p>
          <h1 className="text-subheading font-medium tracking-tight">Pipeline at a glance</h1>
          <p className="text-dense text-text-muted">
            {summary.kpis.total.toLocaleString()} leads in the current view. Open any card to work that slice.
          </p>
        </div>
        <div className="flex flex-wrap gap-phi-8">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              void queryClient.invalidateQueries({ queryKey: ["analytics-summary"] });
              void queryClient.invalidateQueries({ queryKey: ["analytics-series"] });
              void queryClient.invalidateQueries({ queryKey: ["dashboard-activity"] });
            }}
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Refresh
          </Button>
          <Link
            href="/import"
            className="inline-flex h-8 items-center rounded-control border border-border bg-surface px-phi-8 text-dense font-medium hover:bg-surface-hover"
          >
            Import
          </Link>
          <Link
            href={unusedHref}
            className="inline-flex h-8 items-center rounded-control bg-action px-phi-8 text-dense font-medium text-on-action hover:bg-action-hover"
          >
            Work unused leads
          </Link>
        </div>
      </header>

      <DashboardFilters
        value={filters}
        industries={summary.filterOptions.industries}
        executives={(usersQuery.data?.data ?? []).map((row) => ({ value: row.id, label: row.name }))}
        showExecutive={user.role === "ADMIN"}
        onChange={replaceFilters}
        onClear={clearFilters}
      />

      {summary.kpis.total === 0 ? (
        <EmptyState
          title="No leads in this view"
          description="Widen the date range or clear a filter to see pipeline numbers again."
          action={
            <Button type="button" variant="secondary" onClick={clearFilters}>
              Reset filters
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-phi-13 sm:grid-cols-2 xl:grid-cols-4">
            {kpis.map((item, index) => (
              <KpiCard
                key={item.label}
                href={item.href}
                label={item.label}
                value={item.value}
                hint={item.hint}
                icon={item.icon}
                accent={item.accent}
                delay={index * 0.04}
              />
            ))}
          </div>

          <Card className="shadow-card">
            <CardHeader className="flex-row items-center justify-between gap-phi-8 p-phi-13">
              <div>
                <CardTitle className="text-body">Pipeline mix</CardTitle>
                <p className="text-dense text-text-muted">How the current view splits across usage.</p>
              </div>
              <Link href="/analytics" className="text-dense text-link hover:underline">
                Analytics
              </Link>
            </CardHeader>
            <CardBody className="flex flex-col gap-phi-13 px-phi-13 pb-phi-13">
              <div className="flex h-3 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800" aria-hidden="true">
                <span className="bg-action" style={{ width: `${Math.round(unusedShare * 100)}%` }} />
                <span className="bg-primary-800" style={{ width: `${Math.round(inProgressShare * 100)}%` }} />
                <span className="bg-neutral-700 dark:bg-neutral-300" style={{ width: `${Math.round(contactedShare * 100)}%` }} />
                <span className="bg-neutral-400" style={{ width: `${Math.round(remainderShare * 100)}%` }} />
              </div>
              <div className="grid gap-phi-8 sm:grid-cols-2 xl:grid-cols-4">
                <Link href={unusedHref} className="rounded-control border border-border px-phi-13 py-phi-8 hover:bg-surface-hover">
                  <p className="text-[12px] text-text-muted">Unused</p>
                  <p className="text-body font-medium tabular-nums">{summary.kpis.unused.toLocaleString()}</p>
                </Link>
                <Link
                  href={dashboardLeadsHref(scope, [
                    { field: "timesExported", op: "is_not", value: 0 },
                    { field: "timesContacted", op: "is", value: 0 },
                  ])}
                  className="rounded-control border border-border px-phi-13 py-phi-8 hover:bg-surface-hover"
                >
                  <p className="text-[12px] text-text-muted">Exported, not contacted</p>
                  <p className="text-body font-medium tabular-nums">{summary.kpis.inProgress.toLocaleString()}</p>
                </Link>
                <Link
                  href={dashboardLeadsHref(scope, [{ field: "timesContacted", op: "is_not", value: 0 }])}
                  className="rounded-control border border-border px-phi-13 py-phi-8 hover:bg-surface-hover"
                >
                  <p className="text-[12px] text-text-muted">Contacted</p>
                  <p className="text-body font-medium tabular-nums">{summary.kpis.contacted.toLocaleString()}</p>
                </Link>
                <div className="rounded-control border border-border px-phi-13 py-phi-8">
                  <p className="text-[12px] text-text-muted">Replied share of contacted</p>
                  <p className="text-body font-medium tabular-nums">{percent(repliedShare === 0 ? 0 : summary.kpis.replyRate)}</p>
                </div>
              </div>
            </CardBody>
          </Card>
        </>
      )}

      <div className="grid items-stretch gap-phi-13 lg:grid-cols-[minmax(0,1.618fr)_minmax(18rem,1fr)]">
        <TimeseriesChart points={series.points} compact className="shadow-card" />
        <RecentActivity />
      </div>

      {summary.industry.length > 0 ? (
        <Card className="shadow-card">
          <CardHeader className="p-phi-13">
            <CardTitle className="text-body">Industry snapshot</CardTitle>
            <p className="text-dense text-text-muted">Top industries in this view. Open a row to filter the lead table.</p>
          </CardHeader>
          <CardBody className="flex flex-col gap-phi-8 px-phi-13 pb-phi-13">
            {summary.industry.slice(0, 6).map((row) => {
              const href =
                row.key === "Unknown"
                  ? dashboardLeadsHref({ ...scope, industry: unknownIndustry })
                  : dashboardLeadsHref({ ...scope, industry: row.key });
              const width = industryMax === 0 ? 0 : Math.round((row.count / industryMax) * 100);
              return (
                <Link key={row.key} href={href} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-phi-8">
                  <span className="truncate text-dense">{row.label}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                    <span className="block h-full rounded-full bg-chart" style={{ width: `${width}%` }} />
                  </span>
                  <span className="text-dense tabular-nums text-text-muted">{row.count.toLocaleString()}</span>
                </Link>
              );
            })}
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}
