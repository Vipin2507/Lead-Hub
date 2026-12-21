import type { Metadata } from "next";
import { UsersAdmin } from "@/components/admin/users-admin";
import { NoPermissionState } from "@/components/states/status-states";
import { requireUser } from "@/lib/auth/current-user";
import { can } from "@/lib/permissions";

export const metadata: Metadata = {
  title: "Team",
};

export default async function AdminPage() {
  const user = await requireUser();
  if (!can(user.role, "users:manage")) {
    return <NoPermissionState />;
  }
  return <UsersAdmin />;
}
