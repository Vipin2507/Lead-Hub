import { CredentialsSignin } from "next-auth";
import { writeAudit, clientIp } from "@/lib/auth/audit";
import { verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { loginSchema } from "@/lib/schemas/auth";

const attemptLimit = 5;
const attemptWindowMs = 15 * 60 * 1000;

export class RateLimitedError extends CredentialsSignin {
  code = "rate_limited";
}

export class InactiveAccountError extends CredentialsSignin {
  code = "inactive";
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function countRecentFailures(email: string): Promise<number> {
  const since = new Date(Date.now() - attemptWindowMs);
  const lastSuccess = await getDb().auditLog.findFirst({
    where: {
      action: "LOGIN_SUCCESS",
      createdAt: { gte: since },
      after: { path: ["email"], equals: email },
    },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  const windowStart =
    lastSuccess && lastSuccess.createdAt > since ? lastSuccess.createdAt : since;

  return getDb().auditLog.count({
    where: {
      action: "LOGIN_FAILED",
      createdAt: { gt: windowStart },
      after: { path: ["email"], equals: email },
    },
  });
}

export async function authorizeCredentials(
  credentials: Partial<Record<"email" | "password", unknown>>,
  request: Request,
) {
  const parsed = loginSchema.safeParse({
    email: typeof credentials.email === "string" ? credentials.email : "",
    password: typeof credentials.password === "string" ? credentials.password : "",
  });
  const ip = clientIp(request.headers);
  const userAgent = request.headers.get("user-agent");

  if (!parsed.success) {
    return null;
  }

  const email = normalizeEmail(parsed.data.email);
  const failures = await countRecentFailures(email);
  if (failures >= attemptLimit) {
    await writeAudit({
      action: "LOGIN_RATE_LIMITED",
      entity: "User",
      after: { email },
      ip,
    });
    throw new RateLimitedError();
  }

  const user = await getDb().user.findUnique({ where: { email } });
  const passwordOk = user ? await verifyPassword(user.passwordHash, parsed.data.password) : false;

  if (!user || !passwordOk) {
    await writeAudit({
      action: "LOGIN_FAILED",
      entity: "User",
      entityId: user?.id,
      after: { email },
      ip,
    });
    return null;
  }

  if (!user.isActive) {
    await writeAudit({
      actorId: user.id,
      action: "LOGIN_FAILED",
      entity: "User",
      entityId: user.id,
      after: { email, reason: "inactive" },
      ip,
    });
    throw new InactiveAccountError();
  }

  const sessionId = await createSession({ userId: user.id, ip, userAgent });
  await getDb().user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });
  await writeAudit({
    actorId: user.id,
    action: "LOGIN_SUCCESS",
    entity: "User",
    entityId: user.id,
    after: { email },
    ip,
  });

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
    sessionId,
  };
}
