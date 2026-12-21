import type { Metadata } from "next";
import { Suspense } from "react";
import { AnalyticsWorkspace } from "@/components/analytics/analytics-workspace";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Analytics",
};

export default function AnalyticsPage() {
  return (
    <div className="flex flex-col gap-phi-21">
      <header className="flex flex-col gap-phi-8">
        <p className="text-dense font-medium text-link">Analytics</p>
        <h1 className="text-heading font-medium tracking-tight">Charts and breakdowns</h1>
      </header>
      <Suspense fallback={<Skeleton className="h-40 w-full" />}>
        <AnalyticsWorkspace mode="analytics" />
      </Suspense>
    </div>
  );
}
