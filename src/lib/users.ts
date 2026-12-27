import type { Role, User } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/auth/audit";
import { hashPassword } from "@/lib/auth/password";
import { revokeUserSessions } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import type { CreateUserInput, UpdateUserInput } from "@/lib/schemas/auth";

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
};

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    mustChangePassword: user.mustChangePassword,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
  };
}

export class UserRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

async function activeAdminCount(exceptUserId?: string): Promise<number> {
  return getDb().user.count({
    where: {
      role: "ADMIN",
      isActive: true,
      ...(exceptUserId ? { id: { not: exceptUserId } } : {}),
    },
  });
}

export async function listUsers(): Promise<PublicUser[]> {
  const users = await getDb().user.findMany({
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });
  return users.map(toPublicUser);
}

export async function getUser(id: string): Promise<PublicUser | null> {
  const user = await getDb().user.findUnique({ where: { id } });
  return user ? toPublicUser(user) : null;
}

export async function updateOwnProfile(
  userId: string,
  name: string,
  ip: string | null,
): Promise<PublicUser> {
  const current = await getDb().user.findUnique({ where: { id: userId } });
  if (!current) {
    throw new UserRuleError("not_found", "That user does not exist.", 404);
  }

  const user = await getDb().user.update({
    where: { id: userId },
    data: { name: name.trim() },
  });

  await writeAudit({
    actorId: userId,
    action: "PROFILE_UPDATED",
    entity: "User",
    entityId: user.id,
    before: { name: current.name },
    after: { name: user.name },
    ip,
  });

  return toPublicUser(user);
}

export async function createUser(
  input: CreateUserInput,
  actorId: string,
  ip: string | null,
): Promise<PublicUser> {
  const email = input.email.trim().toLowerCase();
  const existing = await getDb().user.findUnique({ where: { email } });
  if (existing) {
    throw new UserRuleError("email_taken", "That email already has an account.", 409);
  }

  const user = await getDb().user.create({
    data: {
      name: input.name.trim(),
      email,
      role: input.role,
      passwordHash: await hashPassword(input.temporaryPassword),
      mustChangePassword: true,
      isActive: true,
    },
  });

  await writeAudit({
    actorId,
    action: "USER_CREATED",
    entity: "User",
    entityId: user.id,
    after: { name: user.name, email: user.email, role: user.role },
    ip,
  });

  return toPublicUser(user);
}

export async function updateUser(
  id: string,
  input: UpdateUserInput,
  actorId: string,
  ip: string | null,
): Promise<PublicUser> {
  const current = await getDb().user.findUnique({ where: { id } });
  if (!current) {
    throw new UserRuleError("not_found", "That user does not exist.", 404);
  }

  const nextRole = input.role ?? current.role;
  const nextActive = input.isActive ?? current.isActive;
  const losesAdmin =
    current.role === "ADMIN" && current.isActive && (nextRole !== "ADMIN" || nextActive === false);

  if (losesAdmin && (await activeAdminCount(current.id)) === 0) {
    throw new UserRuleError("last_admin", "The last active admin cannot be removed.", 409);
  }

  if (current.id === actorId && input.isActive === false) {
    throw new UserRuleError("self_deactivate", "You cannot deactivate your own account.", 409);
  }

  const user = await getDb().user.update({
    where: { id },
    data: {
      ...(input.name ? { name: input.name.trim() } : {}),
      ...(input.role ? { role: input.role } : {}),
      ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
      ...(input.temporaryPassword
        ? {
            passwordHash: await hashPassword(input.temporaryPassword),
            mustChangePassword: true,
          }
        : {}),
    },
  });

  const shouldRevoke =
    input.isActive === false || input.temporaryPassword !== undefined || input.role !== undefined;
  if (shouldRevoke) {
    await revokeUserSessions(user.id);
  }

  const action =
    input.isActive === false
      ? "USER_DEACTIVATED"
      : input.isActive === true && !current.isActive
        ? "USER_REACTIVATED"
        : input.temporaryPassword
          ? "USER_PASSWORD_RESET"
          : "USER_UPDATED";

  await writeAudit({
    actorId,
    action,
    entity: "User",
    entityId: user.id,
    before: {
      name: current.name,
      role: current.role,
      isActive: current.isActive,
    },
    after: {
      name: user.name,
      role: user.role,
      isActive: user.isActive,
      mustChangePassword: user.mustChangePassword,
    },
    ip,
  });

  return toPublicUser(user);
}

export async function listUserActivity(userId: string) {
  const rows = await getDb().auditLog.findMany({
    where: {
      OR: [{ actorId: userId }, { entity: "User", entityId: userId }],
    },
    orderBy: { createdAt: "desc" },
    take: 30,
    include: { actor: { select: { name: true } } },
  });

  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    entity: row.entity,
    entityId: row.entityId,
    actorName: row.actor?.name ?? "System",
    createdAt: row.createdAt.toISOString(),
    ip: row.ip,
  }));
}
