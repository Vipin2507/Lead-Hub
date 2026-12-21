import type { Metadata } from "next";
import { TemplatesAdmin } from "@/components/admin/templates-admin";
import { NoPermissionState } from "@/components/states/status-states";
import { requireUser } from "@/lib/auth/current-user";
import { can } from "@/lib/permissions";

export const metadata: Metadata = {
  title: "Templates",
};

export default async function TemplatesPage() {
  const user = await requireUser();
  if (!can(user.role, "templates:manage")) {
    return <NoPermissionState />;
  }
  return (
    <div className="flex flex-col gap-phi-21">
      <header className="flex flex-col gap-phi-8">
        <p className="text-dense font-medium text-link">Admin</p>
        <h1 className="text-heading font-medium tracking-tight">Templates</h1>
      </header>
      <TemplatesAdmin />
    </div>
  );
}
