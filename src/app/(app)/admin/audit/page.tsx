import type { Metadata } from "next";
import { Suspense } from "react";
import { AuditWorkspace } from "@/components/admin/audit-workspace";
import { NoPermissionState } from "@/components/states/status-states";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/current-user";
import { can } from "@/lib/permissions";

export const metadata: Metadata = {
  title: "Audit",
};

export default async function AuditPage() {
  const user = await requireUser();
  if (!can(user.role, "audit:read")) {
    return <NoPermissionState />;
  }

  return (
    <div className="flex flex-col gap-phi-21">
      <header className="flex flex-col gap-phi-8">
        <p className="text-dense font-medium text-link">Audit</p>
        <h1 className="text-heading font-medium tracking-tight">Activity log</h1>
      </header>
      <Suspense fallback={<Skeleton className="h-40 w-full" />}>
        <AuditWorkspace />
      </Suspense>
    </div>
  );
}
