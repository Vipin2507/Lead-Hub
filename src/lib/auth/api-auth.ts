import { auth } from "@/auth";
import { apiError } from "@/lib/api";
import { readLiveSession, type LiveUser } from "@/lib/auth/session";
import { can, type Permission } from "@/lib/permissions";

export async function requireApiUser(options?: {
  permission?: Permission;
  allowPasswordChange?: boolean;
}): Promise<{ user: LiveUser } | { response: Response }> {
  const session = await auth();
  const sessionId = session?.user?.sessionId;
  const user = sessionId ? await readLiveSession(sessionId) : null;

  if (!user) {
    return { response: apiError(401, "unauthenticated", "Sign in to continue.") };
  }

  if (user.mustChangePassword && !options?.allowPasswordChange) {
    return {
      response: apiError(403, "password_change_required", "Change your temporary password first."),
    };
  }

  if (options?.permission && !can(user.role, options.permission)) {
    return { response: apiError(403, "forbidden", "You do not have access to this action.") };
  }

  return { user };
}

export function assertSameOrigin(request: Request): Response | null {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) {
    return apiError(403, "csrf", "This request is missing its origin.");
  }

  let originHost = "";
  try {
    originHost = new URL(origin).host;
  } catch {
    return apiError(403, "csrf", "This request has an invalid origin.");
  }

  if (originHost !== host) {
    return apiError(403, "csrf", "This request came from another site.");
  }

  return null;
}
