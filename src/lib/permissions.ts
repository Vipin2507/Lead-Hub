import type { Role } from "@/generated/prisma/client";

export type Permission =
  | "leads:read"
  | "leads:write"
  | "leads:archive"
  | "leads:restore"
  | "leads:purge"
  | "leads:reassign"
  | "lists:create"
  | "exports:read"
  | "users:manage"
  | "templates:manage"
  | "settings:manage"
  | "suppression:add"
  | "suppression:remove"
  | "audit:read";

export type Access = "own" | "all" | "none";

export type RoleSession = {
  id: string;
  role: Role;
};

const matrix: Record<Role, Record<Permission, Access>> = {
  EXECUTIVE: {
    "leads:read": "own",
    "leads:write": "own",
    "leads:archive": "own",
    "leads:restore": "none",
    "leads:purge": "none",
    "leads:reassign": "none",
    "lists:create": "own",
    "exports:read": "own",
    "users:manage": "none",
    "templates:manage": "none",
    "settings:manage": "none",
    "suppression:add": "own",
    "suppression:remove": "none",
    "audit:read": "own",
  },
  ADMIN: {
    "leads:read": "all",
    "leads:write": "all",
    "leads:archive": "all",
    "leads:restore": "all",
    "leads:purge": "all",
    "leads:reassign": "all",
    "lists:create": "all",
    "exports:read": "all",
    "users:manage": "all",
    "templates:manage": "all",
    "settings:manage": "all",
    "suppression:add": "all",
    "suppression:remove": "all",
    "audit:read": "all",
  },
};

export function accessFor(role: Role, permission: Permission): Access {
  return matrix[role][permission];
}

export function can(role: Role, permission: Permission): boolean {
  return accessFor(role, permission) !== "none";
}

/**
 * Shared owner filter for lead, list, and export queries.
 * Executives are limited to their own rows. Admins are not filtered.
 */
export function scopeByRole(session: RoleSession): { ownerId?: string } {
  if (session.role === "ADMIN") {
    return {};
  }
  return { ownerId: session.id };
}

export function canReadOwned(session: RoleSession, ownerId: string): boolean {
  const scope = scopeByRole(session);
  return scope.ownerId === undefined || scope.ownerId === ownerId;
}
