import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardWorkspace } from "@/components/analytics/dashboard-workspace";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-phi-21">
      <header className="flex flex-col gap-phi-8">
        <p className="text-dense font-medium text-link">Dashboard</p>
        <h1 className="text-heading font-medium tracking-tight">Pipeline at a glance</h1>
      </header>
      <Suspense fallback={<Skeleton className="h-40 w-full" />}>
        <DashboardWorkspace />
      </Suspense>
    </div>
  );
}
