"use client";

import { useReducedMotion } from "framer-motion";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { contrastFloor, contrastPairs, contrastRatio } from "@/lib/tokens";

const chartData = contrastPairs.map((pair) => ({
  label: pair.label,
  ratio: Number(contrastRatio(pair.foreground, pair.background).toFixed(2)),
}));

export function ContrastChart() {
  const reduced = useReducedMotion();

  if (chartData.length === 0) {
    return <p className="text-text-muted">No contrast pairs to chart.</p>;
  }

  return (
    <div className="h-80 w-full text-chart" data-testid="contrast-chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 64 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="label"
            interval={0}
            angle={-40}
            textAnchor="end"
            height={72}
            tick={{ fill: "var(--text-muted)", fontSize: 11 }}
          />
          <YAxis
            domain={[0, 20]}
            tick={{ fill: "var(--text-muted)", fontSize: 12 }}
            width={32}
          />
          <Tooltip
            cursor={{ fill: "var(--surface-hover)" }}
            contentStyle={{
              background: "var(--surface-raised)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              color: "var(--text)",
            }}
          />
          <ReferenceLine
            y={contrastFloor}
            stroke="var(--text-muted)"
            strokeDasharray="4 4"
            label={{ value: "4.5", fill: "var(--text-muted)", fontSize: 12 }}
          />
          <Bar
            dataKey="ratio"
            fill="currentColor"
            radius={[4, 4, 0, 0]}
            isAnimationActive={!reduced}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
