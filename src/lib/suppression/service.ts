import type { SuppressionType } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/auth/audit";
import type { LiveUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { normalizeEmail } from "@/lib/leads/normalize";
import { can } from "@/lib/permissions";

export class SuppressionError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export type PublicSuppression = {
  id: string;
  value: string;
  type: SuppressionType;
  reason: string | null;
  addedByName: string;
  createdAt: string;
};

function normalizeValue(type: SuppressionType, value: string): string {
  const trimmed = value.trim().toLowerCase();
  if (type === "EMAIL") {
    return normalizeEmail(trimmed);
  }
  return trimmed.replace(/^@/, "").replace(/^www\./, "");
}

export async function listSuppressions(): Promise<PublicSuppression[]> {
  const rows = await getDb().suppression.findMany({
    include: { addedBy: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((row) => ({
    id: row.id,
    value: row.value,
    type: row.type,
    reason: row.reason,
    addedByName: row.addedBy.name,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function addSuppression(
  user: LiveUser,
  input: { value: string; type: SuppressionType; reason?: string },
  ip: string | null,
) {
  if (!can(user.role, "suppression:add")) {
    throw new SuppressionError("forbidden", "You cannot add a suppression.", 403);
  }
  const value = normalizeValue(input.type, input.value);
  if (!value) {
    throw new SuppressionError("invalid", "Enter an email or domain.");
  }
  const existing = await getDb().suppression.findUnique({
    where: { type_value: { type: input.type, value } },
  });
  if (existing) {
    return {
      id: existing.id,
      value: existing.value,
      type: existing.type,
      reason: existing.reason,
      addedByName: user.name,
      createdAt: existing.createdAt.toISOString(),
    };
  }
  const row = await getDb().suppression.create({
    data: {
      value,
      type: input.type,
      reason: input.reason?.trim() || null,
      addedById: user.id,
    },
    include: { addedBy: { select: { name: true } } },
  });
  await writeAudit({
    actorId: user.id,
    action: "SUPPRESSION_ADDED",
    entity: "Suppression",
    entityId: row.id,
    after: { value: row.value, type: row.type },
    ip,
  });
  return {
    id: row.id,
    value: row.value,
    type: row.type,
    reason: row.reason,
    addedByName: row.addedBy.name,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function removeSuppression(user: LiveUser, id: string, ip: string | null) {
  if (!can(user.role, "suppression:remove")) {
    throw new SuppressionError("forbidden", "Only an admin can remove a suppression.", 403);
  }
  const row = await getDb().suppression.findUnique({ where: { id } });
  if (!row) {
    throw new SuppressionError("not_found", "That suppression does not exist.", 404);
  }
  await getDb().suppression.delete({ where: { id } });
  await writeAudit({
    actorId: user.id,
    action: "SUPPRESSION_REMOVED",
    entity: "Suppression",
    entityId: id,
    before: { value: row.value, type: row.type },
    ip,
  });
  return { id };
}

export async function suppressLeadEmail(user: LiveUser, email: string, reason: string) {
  await addSuppression(user, { value: email, type: "EMAIL", reason }, null);
}
