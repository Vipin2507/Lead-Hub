import type { Metadata } from "next";
import { Suspense } from "react";
import { LeadsWorkspace } from "@/components/leads/leads-workspace";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Leads",
};

export default function LeadsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-40 w-full" />}>
      <LeadsWorkspace />
    </Suspense>
  );
}
