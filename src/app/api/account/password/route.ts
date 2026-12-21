import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp, writeAudit } from "@/lib/auth/audit";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { revokeUserSessions } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { changePasswordSchema } from "@/lib/schemas/auth";

export async function POST(request: Request) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ allowPasswordChange: true });
  if ("response" in access) {
    return access.response;
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the password fields.", fieldErrors(parsed.error.issues));
  }

  const user = await getDb().user.findUnique({ where: { id: access.user.id } });
  if (!user) {
    return apiError(401, "unauthenticated", "Sign in to continue.");
  }

  const currentOk = await verifyPassword(user.passwordHash, parsed.data.currentPassword);
  if (!currentOk) {
    return apiError(400, "invalid", "The current password is incorrect.", {
      currentPassword: "The current password is incorrect.",
    });
  }

  await getDb().user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(parsed.data.nextPassword),
      mustChangePassword: false,
    },
  });
  await revokeUserSessions(user.id, access.user.sessionId);
  await writeAudit({
    actorId: user.id,
    action: "PASSWORD_CHANGED",
    entity: "User",
    entityId: user.id,
    ip: clientIp(request.headers),
  });

  return apiData({ changed: true });
}
