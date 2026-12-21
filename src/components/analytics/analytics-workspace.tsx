"use client";

import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCurrentUser } from "@/components/auth/user-provider";
import { BreakdownChart, Heatmap, TimeseriesChart } from "@/components/analytics/charts";
import { DateRangeBar } from "@/components/analytics/date-range-bar";
import { CountUp } from "@/components/motion/count-up";
import { EmptyState, ErrorState } from "@/components/states/status-states";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fieldHref, leadsDocumentHref, leadsHref, sizeHref } from "@/lib/analytics/links";
import type { AnalyticsSummary, TimeseriesPoint } from "@/lib/analytics/service";
import type { PublicUser } from "@/lib/users";

type SummaryResponse = { data: AnalyticsSummary };
type SeriesResponse = { data: { range: { from: string; to: string }; points: TimeseriesPoint[] } };
type UsersResponse = { data: PublicUser[] };

function queryString(params: URLSearchParams): string {
  const next = new URLSearchParams();
  const from = params.get("from");
  const to = params.get("to");
  const ownerId = params.get("ownerId");
  if (from) next.set("from", from);
  if (to) next.set("to", to);
  if (ownerId) next.set("ownerId", ownerId);
  const encoded = next.toString();
  return encoded ? `?${encoded}` : "";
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

function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

export function AnalyticsWorkspace({ mode }: { mode: "dashboard" | "analytics" }) {
  const user = useCurrentUser();
  const reduced = useReducedMotion();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = queryString(searchParams);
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

  function updateRange(next: { from: string; to: string }) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("from", next.from);
    params.set("to", next.to);
    router.replace(`${pathname}?${params.toString()}`);
  }

  function updateOwner(ownerId: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (ownerId) {
      params.set("ownerId", ownerId);
    } else {
      params.delete("ownerId");
    }
    router.replace(`${pathname}?${params.toString()}`);
  }

  if (summaryQuery.isLoading || seriesQuery.isLoading) {
    return (
      <div className="flex flex-col gap-phi-13">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (summaryQuery.isError || seriesQuery.isError || !summaryQuery.data || !seriesQuery.data) {
    return <ErrorState />;
  }

  const summary = summaryQuery.data.data;
  const series = seriesQuery.data.data;
  const from = searchParams.get("from") ?? summary.range.from;
  const to = searchParams.get("to") ?? summary.range.to;

  const kpis = [
    { label: "Total", value: summary.kpis.total, href: leadsHref([{ field: "createdAt", op: "custom_range", value: { from, to } }]) },
    { label: "New", value: summary.kpis.new, href: leadsHref([{ field: "status", op: "is", value: "NEW" }]) },
    {
      label: "Unused",
      value: summary.kpis.unused,
      href: leadsHref([
        { field: "timesExported", op: "is", value: 0 },
        { field: "timesContacted", op: "is", value: 0 },
        { field: "status", op: "in_list", value: ["NEW", "IN_LIST", "EXPORTED"] },
      ]),
    },
    { label: "Exported", value: summary.kpis.exported, href: leadsHref([{ field: "timesExported", op: "is_not", value: 0 }]) },
    {
      label: "Contacted",
      value: summary.kpis.contacted,
      href: leadsDocumentHref({
        combinator: "OR",
        groups: [
          { combinator: "AND", rules: [{ field: "timesContacted", op: "is_not", value: 0 }] },
          {
            combinator: "AND",
            rules: [
              {
                field: "status",
                op: "in_list",
                value: ["CONTACTED", "REPLIED", "INTERESTED", "NOT_INTERESTED", "BOUNCED", "UNSUBSCRIBED"],
              },
            ],
          },
        ],
      }),
    },
    {
      label: "Replied",
      value: summary.kpis.replied,
      href: leadsHref([{ field: "status", op: "in_list", value: ["REPLIED", "INTERESTED", "NOT_INTERESTED"] }]),
    },
    { label: "Interested", value: summary.kpis.interested, href: leadsHref([{ field: "status", op: "is", value: "INTERESTED" }]) },
    { label: "Bounce rate", value: percent(summary.kpis.bounceRate), href: leadsHref([{ field: "status", op: "is", value: "BOUNCED" }]) },
    { label: "Reply rate", value: percent(summary.kpis.replyRate), href: leadsHref([{ field: "status", op: "in_list", value: ["REPLIED", "INTERESTED", "NOT_INTERESTED"] }]) },
  ];

  return (
    <div className="flex flex-col gap-phi-21">
      <div className="flex flex-col gap-phi-13 lg:flex-row lg:items-end lg:justify-between">
        <DateRangeBar from={from} to={to} onChange={updateRange} />
        {user.role === "ADMIN" ? (
          <label className="flex flex-col gap-phi-4 text-dense">
            Executive
            <select
              className="h-10 rounded-control border border-border bg-surface px-phi-13"
              value={searchParams.get("ownerId") ?? ""}
              onChange={(event) => updateOwner(event.target.value)}
            >
              <option value="">Whole team</option>
              {(usersQuery.data?.data ?? []).map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {summary.kpis.total === 0 ? (
        <EmptyState
          title="No leads in this range"
          description="Upload or add leads, then return to this screen."
        />
      ) : (
        <div className="grid gap-phi-13 sm:grid-cols-2 xl:grid-cols-3">
          {kpis.map((item, index) => (
            <motion.div
              key={item.label}
              initial={false}
              animate={reduced ? { opacity: 1, y: 0 } : { opacity: [0, 1], y: [8, 0] }}
              transition={{
                duration: reduced ? 0 : 0.35,
                delay: reduced ? 0 : index * 0.05,
                ease: "easeOut",
              }}
            >
              <Link href={item.href}>
                <Card className="h-full transition-colors duration-150 hover:bg-surface-hover">
                  <CardBody className="pt-phi-21">
                    <p className="text-dense text-text-muted">{item.label}</p>
                    <p className="text-subheading font-medium">
                      {typeof item.value === "number" ? <CountUp value={item.value} /> : item.value}
                    </p>
                  </CardBody>
                </Card>
              </Link>
            </motion.div>
          ))}
        </div>
      )}

      <TimeseriesChart points={series.points} />

      {mode === "analytics" ? (
        <>
          <div className="grid gap-phi-21 lg:grid-cols-2">
            <BreakdownChart
              title="Industry"
              rows={summary.industry}
              hrefFor={(key) => fieldHref("industry", key)}
            />
            <BreakdownChart
              title="Designation"
              rows={summary.designation}
              hrefFor={(key) => fieldHref("designation", key)}
            />
            <BreakdownChart title="Company size" rows={summary.companySize} hrefFor={sizeHref} />
            <Card>
              <CardHeader>
                <CardTitle>Template performance</CardTitle>
              </CardHeader>
              <CardBody>
                {summary.templates.length === 0 ? (
                  <EmptyState
                    title="No contacted templates"
                    description="Mark leads as contacted with a template to compare reply rates."
                  />
                ) : (
                  <ul className="flex flex-col gap-phi-8">
                    {summary.templates.map((row) => (
                      <li key={row.srNo}>
                        <Link
                          href={leadsHref([{ field: "templateSrNo", op: "is", value: row.srNo }])}
                          className="text-dense text-link hover:underline"
                        >
                          {row.srNo}: {row.replied} replied of {row.contacted} contacted ({percent(row.replyRate)})
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Data quality</CardTitle>
            </CardHeader>
            <CardBody className="grid gap-phi-8 sm:grid-cols-2">
              <Link href={leadsHref([{ field: "industry", op: "empty" }])} className="text-link hover:underline">
                Missing industry: {summary.quality.missingIndustry.toLocaleString()}
              </Link>
              <Link href={leadsHref([{ field: "website", op: "empty" }])} className="text-link hover:underline">
                Missing website: {summary.quality.missingWebsite.toLocaleString()}
              </Link>
              <Link href={leadsHref([{ field: "firstName", op: "empty" }])} className="text-link hover:underline">
                Missing first name: {summary.quality.missingName.toLocaleString()}
              </Link>
              <Link href={leadsHref([{ field: "designation", op: "empty" }])} className="text-link hover:underline">
                Missing designation: {summary.quality.missingDesignation.toLocaleString()}
              </Link>
              <Link href={leadsHref([{ field: "duplicate", op: "is", value: "true" }])} className="text-link hover:underline">
                Duplicate leads: {summary.quality.duplicates.toLocaleString()}
              </Link>
            </CardBody>
          </Card>
        </>
      ) : null}

      {mode === "analytics" && user.role === "ADMIN" && summary.executives ? (
        <Card>
          <CardHeader>
            <CardTitle>Per-executive comparison</CardTitle>
          </CardHeader>
          <CardBody>
            {summary.executives.length === 0 ? (
              <EmptyState title="No executive totals" description="No owned leads fall in this range." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-dense">
                  <thead>
                    <tr className="border-b border-border text-text-muted">
                      <th className="py-phi-8 font-medium">Executive</th>
                      <th className="py-phi-8 font-medium">Total</th>
                      <th className="py-phi-8 font-medium">Unused</th>
                      <th className="py-phi-8 font-medium">Contacted</th>
                      <th className="py-phi-8 font-medium">Reply rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.executives.map((row) => (
                      <tr key={row.ownerId} className="border-b border-border">
                        <td className="py-phi-8">
                          <Link href={`/admin/users/${row.ownerId}`} className="text-link hover:underline">
                            {row.name}
                          </Link>
                        </td>
                        <td className="py-phi-8">
                          <Link href={leadsHref([{ field: "ownerId", op: "is", value: row.ownerId }])} className="text-link hover:underline">
                            {row.total.toLocaleString()}
                          </Link>
                        </td>
                        <td className="py-phi-8">{row.unused.toLocaleString()}</td>
                        <td className="py-phi-8">{row.contacted.toLocaleString()}</td>
                        <td className="py-phi-8">{percent(row.replyRate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      ) : null}

      {mode === "analytics" && user.role === "ADMIN" && summary.heatmap ? <Heatmap cells={summary.heatmap} /> : null}

      {mode === "analytics" && user.role === "ADMIN" && summary.inactiveUsers ? (
        <Card>
          <CardHeader>
            <CardTitle>Inactive users</CardTitle>
          </CardHeader>
          <CardBody>
            {summary.inactiveUsers.length === 0 ? (
              <p className="text-text-muted">Every active account signed in during the last 30 days.</p>
            ) : (
              <ul className="flex flex-col gap-phi-8">
                {summary.inactiveUsers.map((row) => (
                  <li key={row.id}>
                    <Link href={`/admin/users/${row.id}`} className="text-link hover:underline">
                      {row.name}
                    </Link>
                    <span className="text-text-muted">
                      {" "}
                      · {row.lastLoginAt ? new Date(row.lastLoginAt).toLocaleString() : "Never signed in"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      ) : null}

      {mode === "analytics" && user.role === "ADMIN" && summary.unusedByOwner && summary.unusedByIndustry ? (
        <div className="grid gap-phi-21 lg:grid-cols-2">
          <BreakdownChart
            title="Unused data by owner"
            rows={summary.unusedByOwner}
            hrefFor={(key) =>
              leadsHref([
                { field: "ownerId", op: "is", value: key },
                { field: "timesExported", op: "is", value: 0 },
                { field: "timesContacted", op: "is", value: 0 },
                { field: "status", op: "in_list", value: ["NEW", "IN_LIST", "EXPORTED"] },
              ])
            }
          />
          <BreakdownChart
            title="Unused data by industry"
            rows={summary.unusedByIndustry}
            hrefFor={(key) =>
              key === "Unknown"
                ? leadsHref([
                    { field: "industry", op: "empty" },
                    { field: "timesExported", op: "is", value: 0 },
                    { field: "timesContacted", op: "is", value: 0 },
                    { field: "status", op: "in_list", value: ["NEW", "IN_LIST", "EXPORTED"] },
                  ])
                : leadsHref([
                    { field: "industry", op: "is", value: key },
                    { field: "timesExported", op: "is", value: 0 },
                    { field: "timesContacted", op: "is", value: 0 },
                    { field: "status", op: "in_list", value: ["NEW", "IN_LIST", "EXPORTED"] },
                  ])
            }
          />
        </div>
      ) : null}
    </div>
  );
}
