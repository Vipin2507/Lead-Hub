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
      <Suspense fallback={<Skeleton className="h-40 w-full" />}>
        <DashboardWorkspace />
      </Suspense>
    </div>
  );
}
