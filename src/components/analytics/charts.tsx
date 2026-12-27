"use client";

import { useReducedMotion } from "framer-motion";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { EmptyState } from "@/components/states/status-states";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const tooltipStyle = {
  background: "var(--surface-raised)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  color: "var(--text)",
};

export function ChartCard({
  title,
  empty,
  children,
  compact = false,
  className,
}: {
  title: string;
  empty: boolean;
  children: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Card className={cn("h-full", className)}>
      <CardHeader className={compact ? "p-phi-13" : undefined}>
        <CardTitle className={compact ? "text-body" : undefined}>{title}</CardTitle>
      </CardHeader>
      <CardBody className={compact ? "px-phi-13 pb-phi-13" : undefined}>
        {empty ? (
          <EmptyState
            title="No data in this range"
            description="Widen the date range or add leads to see this chart."
          />
        ) : (
          children
        )}
      </CardBody>
    </Card>
  );
}

export function BreakdownChart({
  title,
  rows,
  hrefFor,
}: {
  title: string;
  rows: { key: string; label: string; count: number }[];
  hrefFor: (key: string) => string;
}) {
  const reduced = useReducedMotion();
  const total = rows.reduce((sum, row) => sum + row.count, 0);

  return (
    <ChartCard title={title} empty={total === 0}>
      <div className="h-80 w-full text-chart">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 48 }}>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis
              dataKey="label"
              interval={0}
              angle={-30}
              textAnchor="end"
              height={56}
              tick={{ fill: "var(--text-muted)", fontSize: 11 }}
            />
            <YAxis allowDecimals={false} tick={{ fill: "var(--text-muted)", fontSize: 12 }} width={56} />
            <Tooltip cursor={{ fill: "var(--surface-hover)" }} contentStyle={tooltipStyle} />
            <Bar
              dataKey="count"
              fill="currentColor"
              radius={[4, 4, 0, 0]}
              isAnimationActive={!reduced}
              cursor="pointer"
              onClick={(entry) => {
                const payload = entry.payload as { key?: string } | undefined;
                const key = payload?.key ?? "";
                if (key) {
                  window.location.assign(hrefFor(key));
                }
              }}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-phi-13 flex flex-col gap-phi-4">
        {rows.map((row) => (
          <li key={row.key}>
            <Link href={hrefFor(row.key)} className="text-dense text-link hover:underline">
              {row.label}: {row.count.toLocaleString()}
            </Link>
          </li>
        ))}
      </ul>
    </ChartCard>
  );
}

export function TimeseriesChart({
  points,
  compact = false,
  className,
}: {
  points: { day: string; uploads: number; contacts: number }[];
  compact?: boolean;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const empty = points.every((point) => point.uploads === 0 && point.contacts === 0);

  return (
    <ChartCard title="Uploads and contacts over time" empty={empty} compact={compact} className={className}>
      <div className={compact ? "h-56 w-full" : "h-80 w-full"}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis dataKey="day" tick={{ fill: "var(--text-muted)", fontSize: 11 }} minTickGap={24} />
            <YAxis allowDecimals={false} tick={{ fill: "var(--text-muted)", fontSize: 12 }} width={56} />
            <Tooltip contentStyle={tooltipStyle} />
            <Line
              type="monotone"
              dataKey="uploads"
              stroke="var(--chart-highlight)"
              strokeWidth={2}
              dot={false}
              isAnimationActive={!reduced}
            />
            <Line
              type="monotone"
              dataKey="contacts"
              stroke="var(--text-muted)"
              strokeWidth={2}
              dot={false}
              isAnimationActive={!reduced}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-phi-8 flex flex-wrap items-center gap-phi-13 text-dense text-text-muted">
        <span className="inline-flex items-center gap-phi-4">
          <span className="size-2 rounded-full bg-chart" aria-hidden="true" />
          Uploads
        </span>
        <span className="inline-flex items-center gap-phi-4">
          <span className="size-2 rounded-full bg-text-muted" aria-hidden="true" />
          Contacts
        </span>
      </div>
      <Link
        href={`/leads?filter=${encodeURIComponent(
          JSON.stringify({
            combinator: "AND",
            groups: [
              {
                combinator: "AND",
                rules: [
                  {
                    field: "createdAt",
                    op: "custom_range",
                    value: { from: points[0]?.day, to: points[points.length - 1]?.day },
                  },
                ],
              },
            ],
          }),
        )}`}
        className="mt-phi-8 inline-block text-dense text-link hover:underline"
      >
        Open leads in this range
      </Link>
    </ChartCard>
  );
}

export function Heatmap({ cells }: { cells: { weekday: number; hour: number; count: number }[] }) {
  const max = cells.reduce((highest, cell) => Math.max(highest, cell.count), 0);
  const lookup = new Map(cells.map((cell) => [`${cell.weekday}-${cell.hour}`, cell.count]));
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <ChartCard title="Activity heatmap" empty={max === 0}>
      <div className="overflow-x-auto">
        <div className="grid min-w-[640px] grid-cols-[48px_repeat(24,minmax(0,1fr))] gap-px text-[10px] text-text-muted">
          <span />
          {Array.from({ length: 24 }, (_, hour) => (
            <span key={hour} className="text-center">
              {hour}
            </span>
          ))}
          {days.map((day, weekday) => (
            <div key={day} className="contents">
              <span className="self-center">{day}</span>
              {Array.from({ length: 24 }, (_, hour) => {
                const count = lookup.get(`${weekday}-${hour}`) ?? 0;
                const intensity = max === 0 ? 0 : count / max;
                return (
                  <span
                    key={`${day}-${hour}`}
                    title={`${day} ${hour}:00 · ${count}`}
                    className="h-5 rounded-[2px] bg-neutral-200 dark:bg-neutral-800"
                    style={{
                      background:
                        count === 0
                          ? undefined
                          : `color-mix(in srgb, var(--chart-highlight) ${Math.round(intensity * 100)}%, var(--surface-hover))`,
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <Link href="/admin/audit" className="mt-phi-13 inline-block text-dense text-link hover:underline">
        Open the audit log
      </Link>
    </ChartCard>
  );
}
