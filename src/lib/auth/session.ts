import type { Role } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";

export const sessionMaxAgeSeconds = 60 * 60 * 8;

export type LiveUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
  sessionId: string;
};

export async function createSession(input: {
  userId: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<string> {
  const session = await getDb().session.create({
    data: {
      userId: input.userId,
      expiresAt: new Date(Date.now() + sessionMaxAgeSeconds * 1000),
      ip: input.ip,
      userAgent: input.userAgent,
    },
  });
  return session.id;
}

export async function readLiveSession(sessionId: string): Promise<LiveUser | null> {
  const row = await getDb().session.findUnique({
    where: { id: sessionId },
    include: { user: true },
  });

  if (!row || row.revokedAt || row.expiresAt.getTime() <= Date.now() || !row.user.isActive) {
    return null;
  }

  return {
    id: row.user.id,
    name: row.user.name,
    email: row.user.email,
    role: row.user.role,
    mustChangePassword: row.user.mustChangePassword,
    sessionId: row.id,
  };
}

export async function revokeSession(sessionId: string): Promise<void> {
  await getDb().session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeUserSessions(userId: string, exceptSessionId?: string): Promise<void> {
  await getDb().session.updateMany({
    where: {
      userId,
      revokedAt: null,
      ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
    },
    data: { revokedAt: new Date() },
  });
}
