import type { Metadata } from "next";
import { UserDetail } from "@/components/admin/user-detail";
import { NoPermissionState } from "@/components/states/status-states";
import { requireUser } from "@/lib/auth/current-user";
import { can } from "@/lib/permissions";

export const metadata: Metadata = {
  title: "User",
};

export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!can(user.role, "users:manage")) {
    return <NoPermissionState />;
  }
  const { id } = await params;
  return <UserDetail userId={id} />;
}
