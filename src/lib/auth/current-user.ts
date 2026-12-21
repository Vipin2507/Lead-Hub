import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { readLiveSession, type LiveUser } from "@/lib/auth/session";
import { can, type Permission } from "@/lib/permissions";

export async function getCurrentUser(): Promise<LiveUser | null> {
  const session = await auth();
  const sessionId = session?.user?.sessionId;
  if (!sessionId) {
    return null;
  }
  return readLiveSession(sessionId);
}

export async function requireUser(): Promise<LiveUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (user.mustChangePassword) {
    redirect("/change-password");
  }
  return user;
}

export async function requirePermission(permission: Permission): Promise<LiveUser> {
  const user = await requireUser();
  if (!can(user.role, permission)) {
    redirect("/forbidden");
  }
  return user;
}
