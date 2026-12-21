import type { Metadata } from "next";
import { SettingsAdmin } from "@/components/admin/settings-admin";
import { NoPermissionState } from "@/components/states/status-states";
import { requireUser } from "@/lib/auth/current-user";
import { can } from "@/lib/permissions";

export const metadata: Metadata = {
  title: "Settings",
};

export default async function SettingsPage() {
  const user = await requireUser();
  if (!can(user.role, "settings:manage")) {
    return <NoPermissionState />;
  }
  return (
    <div className="flex flex-col gap-phi-21">
      <header className="flex flex-col gap-phi-8">
        <p className="text-dense font-medium text-link">Admin</p>
        <h1 className="text-heading font-medium tracking-tight">Settings</h1>
      </header>
      <SettingsAdmin />
    </div>
  );
}
