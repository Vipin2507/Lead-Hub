import type { LiveUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { parseDateRange } from "@/lib/analytics/range";
import type { AuditQuery } from "@/lib/schemas/analytics";

export type PublicAuditRow = {
  id: string;
  createdAt: string;
  action: string;
  entity: string;
  entityId: string | null;
  actorName: string;
  ip: string | null;
};

export async function listAuditLogs(user: LiveUser, query: AuditQuery) {
  const range = query.from || query.to ? parseDateRange(query.from, query.to) : null;
  const where = {
    ...(user.role === "ADMIN" ? {} : { actorId: user.id }),
    ...(query.action ? { action: query.action } : {}),
    ...(range ? { createdAt: { gte: range.from, lte: range.to } } : {}),
  };

  const [total, rows] = await Promise.all([
    getDb().auditLog.count({ where }),
    getDb().auditLog.findMany({
      where,
      include: { actor: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
  ]);

  return {
    rows: rows.map(
      (row): PublicAuditRow => ({
        id: row.id,
        createdAt: row.createdAt.toISOString(),
        action: row.action,
        entity: row.entity,
        entityId: row.entityId,
        actorName: row.actor?.name ?? "System",
        ip: row.ip,
      }),
    ),
    meta: { total, page: query.page, pageSize: query.pageSize },
  };
}
