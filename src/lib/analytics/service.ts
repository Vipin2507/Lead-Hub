import { Prisma } from "@/generated/prisma/client";
import type { LiveUser } from "@/lib/auth/session";
import { unknownIndustry } from "@/lib/analytics/query";
import { eachDay, parseDateRange, rate, type DateRange } from "@/lib/analytics/range";
import { getDb } from "@/lib/db";
import { scopeByRole } from "@/lib/permissions";
import type { AnalyticsQuery } from "@/lib/schemas/analytics";

const repliedStatuses = ["REPLIED", "INTERESTED", "NOT_INTERESTED"] as const;
const contactedStatuses = [
  "CONTACTED",
  "REPLIED",
  "INTERESTED",
  "NOT_INTERESTED",
  "BOUNCED",
  "UNSUBSCRIBED",
] as const;
const unusedStatuses = ["NEW", "IN_LIST", "EXPORTED"] as const;

function contactedWhere(): Prisma.LeadWhereInput {
  return {
    OR: [{ timesContacted: { gt: 0 } }, { status: { in: [...contactedStatuses] } }],
  };
}

function unusedWhere(): Prisma.LeadWhereInput {
  return {
    timesExported: 0,
    timesContacted: 0,
    status: { in: [...unusedStatuses] },
  };
}

export type BreakdownRow = {
  key: string;
  label: string;
  count: number;
};

export type TemplateRow = {
  srNo: string;
  contacted: number;
  replied: number;
  replyRate: number;
};

export type ExecutiveRow = {
  ownerId: string;
  name: string;
  total: number;
  unused: number;
  contacted: number;
  replied: number;
  replyRate: number;
};

export type HeatCell = {
  weekday: number;
  hour: number;
  count: number;
};

export type InactiveUser = {
  id: string;
  name: string;
  email: string;
  lastLoginAt: string | null;
};

export type AnalyticsSummary = {
  range: { from: string; to: string };
  kpis: {
    total: number;
    new: number;
    unused: number;
    exported: number;
    contacted: number;
    replied: number;
    interested: number;
    bounced: number;
    bounceRate: number;
    replyRate: number;
    inProgress: number;
  };
  filterOptions: {
    industries: { value: string; label: string }[];
  };
  industry: BreakdownRow[];
  designation: BreakdownRow[];
  companySize: BreakdownRow[];
  templates: TemplateRow[];
  quality: {
    missingIndustry: number;
    missingWebsite: number;
    missingName: number;
    missingDesignation: number;
    duplicates: number;
  };
  executives?: ExecutiveRow[];
  heatmap?: HeatCell[];
  inactiveUsers?: InactiveUser[];
  unusedByOwner?: BreakdownRow[];
  unusedByIndustry?: BreakdownRow[];
};

export type TimeseriesPoint = {
  day: string;
  uploads: number;
  contacts: number;
};

function resolvedOwnerId(user: LiveUser, requested?: string): string | undefined {
  const scope = scopeByRole(user);
  if (scope.ownerId) {
    return scope.ownerId;
  }
  return requested;
}

function usageWhere(usage: AnalyticsQuery["usage"]): Prisma.LeadWhereInput | null {
  if (usage === "unused") {
    return unusedWhere();
  }
  if (usage === "exported") {
    return { timesExported: { gt: 0 } };
  }
  if (usage === "contacted") {
    return contactedWhere();
  }
  if (usage === "replied") {
    return { status: { in: [...repliedStatuses] } };
  }
  return null;
}

function extraLeadWhere(query: AnalyticsQuery): Prisma.LeadWhereInput[] {
  const extra: Prisma.LeadWhereInput[] = [];
  if (query.status) {
    extra.push({ status: query.status });
  }
  if (query.industry === unknownIndustry) {
    extra.push({ OR: [{ industry: null }, { industry: "" }] });
  } else if (query.industry) {
    extra.push({ industry: query.industry });
  }
  const usage = usageWhere(query.usage);
  if (usage) {
    extra.push(usage);
  }
  return extra;
}

function leadWhere(user: LiveUser, range: DateRange, query: AnalyticsQuery): Prisma.LeadWhereInput {
  const scopedOwner = resolvedOwnerId(user, query.ownerId);
  const extra = extraLeadWhere(query);
  return {
    archivedAt: null,
    createdAt: { gte: range.from, lte: range.to },
    ...(scopedOwner ? { ownerId: scopedOwner } : {}),
    ...(extra.length ? { AND: extra } : {}),
  };
}

function ownerSql(user: LiveUser, ownerId?: string, alias = ""): Prisma.Sql {
  const scopedOwner = resolvedOwnerId(user, ownerId);
  const column = alias ? Prisma.raw(`${alias}."ownerId"`) : Prisma.raw(`"ownerId"`);
  return scopedOwner ? Prisma.sql`AND ${column} = ${scopedOwner}` : Prisma.empty;
}

function columnSql(name: string, alias = ""): Prisma.Sql {
  return alias ? Prisma.raw(`${alias}."${name}"`) : Prisma.raw(`"${name}"`);
}

function leadSql(user: LiveUser, query: AnalyticsQuery, alias = ""): Prisma.Sql {
  const parts: Prisma.Sql[] = [ownerSql(user, query.ownerId, alias)];
  if (query.status) {
    parts.push(Prisma.sql`AND ${columnSql("status", alias)} = ${query.status}::"LeadStatus"`);
  }
  if (query.industry === unknownIndustry) {
    parts.push(
      Prisma.sql`AND (${columnSql("industry", alias)} IS NULL OR ${columnSql("industry", alias)} = '')`,
    );
  } else if (query.industry) {
    parts.push(Prisma.sql`AND ${columnSql("industry", alias)} = ${query.industry}`);
  }
  if (query.usage === "unused") {
    parts.push(
      Prisma.sql`AND ${columnSql("timesExported", alias)} = 0 AND ${columnSql("timesContacted", alias)} = 0 AND ${columnSql("status", alias)} IN ('NEW', 'IN_LIST', 'EXPORTED')`,
    );
  } else if (query.usage === "exported") {
    parts.push(Prisma.sql`AND ${columnSql("timesExported", alias)} > 0`);
  } else if (query.usage === "contacted") {
    parts.push(
      Prisma.sql`AND (${columnSql("timesContacted", alias)} > 0 OR ${columnSql("status", alias)} IN ('CONTACTED', 'REPLIED', 'INTERESTED', 'NOT_INTERESTED', 'BOUNCED', 'UNSUBSCRIBED'))`,
    );
  } else if (query.usage === "replied") {
    parts.push(
      Prisma.sql`AND ${columnSql("status", alias)} IN ('REPLIED', 'INTERESTED', 'NOT_INTERESTED')`,
    );
  }
  return Prisma.join(parts, " ");
}

function asCount(value: bigint | number | null | undefined): number {
  return Number(value ?? 0);
}

function labelOrUnknown(value: string | null | undefined): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : "Unknown";
}

function topRows(
  rows: { key: string; count: number }[],
  limit = 12,
): BreakdownRow[] {
  return [...rows]
    .sort((left, right) => right.count - left.count || left.key.localeCompare(right.key))
    .slice(0, limit)
    .map((row) => ({ key: row.key, label: row.key, count: row.count }));
}

async function countDuplicates(user: LiveUser, range: DateRange, query: AnalyticsQuery): Promise<number> {
  const owner = ownerSql(user, query.ownerId);
  const filters = leadSql(user, query);
  const rows = await getDb().$queryRaw<{ count: bigint }[]>`
    SELECT COUNT(*)::bigint AS count
    FROM "Lead"
    WHERE "archivedAt" IS NULL
      AND "createdAt" >= ${range.from}
      AND "createdAt" <= ${range.to}
      ${filters}
      AND (
        "normalizedEmail" IN (
          SELECT "normalizedEmail" FROM "Lead"
          WHERE "archivedAt" IS NULL
            ${owner}
          GROUP BY "normalizedEmail"
          HAVING COUNT(*) > 1
        )
        OR (
          "pocLinkedin" IS NOT NULL
          AND "pocLinkedin" <> ''
          AND "pocLinkedin" IN (
            SELECT "pocLinkedin" FROM "Lead"
            WHERE "archivedAt" IS NULL
              AND "pocLinkedin" IS NOT NULL
              AND "pocLinkedin" <> ''
              ${owner}
            GROUP BY "pocLinkedin"
            HAVING COUNT(*) > 1
          )
        )
      )
  `;
  return asCount(rows[0]?.count);
}

async function industryOptions(
  user: LiveUser,
  query: AnalyticsQuery,
): Promise<{ value: string; label: string }[]> {
  const scopedOwner = resolvedOwnerId(user, query.ownerId);
  const where: Prisma.LeadWhereInput = {
    archivedAt: null,
    ...(scopedOwner ? { ownerId: scopedOwner } : {}),
  };
  const [rows, unknownCount] = await Promise.all([
    getDb().lead.findMany({
      where: { ...where, industry: { not: null } },
      distinct: ["industry"],
      select: { industry: true },
      orderBy: { industry: "asc" },
    }),
    getDb().lead.count({
      where: { ...where, OR: [{ industry: null }, { industry: "" }] },
    }),
  ]);
  const options = rows
    .map((row) => row.industry?.trim() ?? "")
    .filter((value) => value.length > 0)
    .map((value) => ({ value, label: value }));
  if (unknownCount > 0) {
    options.push({ value: unknownIndustry, label: "Unknown" });
  }
  return options;
}

export async function getAnalyticsSummary(user: LiveUser, query: AnalyticsQuery): Promise<AnalyticsSummary> {
  const range = parseDateRange(query.from, query.to);
  const where = leadWhere(user, range, query);
  const db = getDb();

  const [
    total,
    fresh,
    unused,
    exported,
    contacted,
    replied,
    interested,
    bounced,
    inProgress,
    missingIndustry,
    missingWebsite,
    missingName,
    missingDesignation,
    duplicates,
    industryGroups,
    designationGroups,
    sizeRows,
    templateGroups,
  ] = await Promise.all([
    db.lead.count({ where }),
    db.lead.count({ where: { ...where, status: "NEW" } }),
    db.lead.count({ where: { ...where, ...unusedWhere() } }),
    db.lead.count({ where: { ...where, timesExported: { gt: 0 } } }),
    db.lead.count({ where: { ...where, ...contactedWhere() } }),
    db.lead.count({ where: { ...where, status: { in: [...repliedStatuses] } } }),
    db.lead.count({ where: { ...where, status: "INTERESTED" } }),
    db.lead.count({ where: { ...where, status: "BOUNCED" } }),
    db.lead.count({
      where: { ...where, timesExported: { gt: 0 }, timesContacted: 0 },
    }),
    db.lead.count({
      where: { ...where, OR: [{ industry: null }, { industry: "" }] },
    }),
    db.lead.count({
      where: { ...where, OR: [{ website: null }, { website: "" }] },
    }),
    db.lead.count({
      where: { ...where, OR: [{ firstName: null }, { firstName: "" }] },
    }),
    db.lead.count({
      where: { ...where, OR: [{ designation: null }, { designation: "" }] },
    }),
    countDuplicates(user, range, query),
    db.lead.groupBy({ by: ["industry"], where, _count: { _all: true } }),
    db.lead.groupBy({ by: ["designation"], where, _count: { _all: true } }),
    db.$queryRaw<{ bucket: string; count: bigint }[]>`
      SELECT
        CASE
          WHEN "employeeMin" IS NULL THEN 'unknown'
          WHEN "employeeMin" <= 10 THEN '1-10'
          WHEN "employeeMin" <= 50 THEN '11-50'
          WHEN "employeeMin" <= 200 THEN '51-200'
          WHEN "employeeMin" <= 500 THEN '201-500'
          WHEN "employeeMin" <= 1000 THEN '501-1000'
          ELSE '1001+'
        END AS bucket,
        COUNT(*)::bigint AS count
      FROM "Lead"
      WHERE "archivedAt" IS NULL
        AND "createdAt" >= ${range.from}
        AND "createdAt" <= ${range.to}
        ${leadSql(user, query)}
      GROUP BY 1
    `,
    db.lead.groupBy({
      by: ["templateSrNo", "status"],
      where: { ...where, ...contactedWhere(), templateSrNo: { not: null } },
      _count: { _all: true },
    }),
  ]);

  const sizeLabels: Record<string, string> = {
    unknown: "Unknown",
    "1-10": "1–10",
    "11-50": "11–50",
    "51-200": "51–200",
    "201-500": "201–500",
    "501-1000": "501–1,000",
    "1001+": "1,001+",
  };
  const sizeMap = new Map<string, BreakdownRow>();
  for (const row of sizeRows) {
    sizeMap.set(row.bucket, {
      key: row.bucket,
      label: sizeLabels[row.bucket] ?? row.bucket,
      count: asCount(row.count),
    });
  }

  const templateMap = new Map<string, { contacted: number; replied: number }>();
  for (const row of templateGroups) {
    const srNo = row.templateSrNo?.trim();
    if (!srNo) {
      continue;
    }
    const current = templateMap.get(srNo) ?? { contacted: 0, replied: 0 };
    current.contacted += row._count._all;
    if (repliedStatuses.includes(row.status as (typeof repliedStatuses)[number])) {
      current.replied += row._count._all;
    }
    templateMap.set(srNo, current);
  }

  const summary: AnalyticsSummary = {
    range: { from: range.fromKey, to: range.toKey },
    kpis: {
      total,
      new: fresh,
      unused,
      exported,
      contacted,
      replied,
      interested,
      bounced,
      bounceRate: rate(bounced, contacted),
      replyRate: rate(replied, contacted),
      inProgress,
    },
    filterOptions: {
      industries: await industryOptions(user, query),
    },
    industry: topRows(
      industryGroups.map((row) => ({ key: labelOrUnknown(row.industry), count: row._count._all })),
    ),
    designation: topRows(
      designationGroups.map((row) => ({
        key: labelOrUnknown(row.designation),
        count: row._count._all,
      })),
    ),
    companySize: [...sizeMap.values()].sort((left, right) => right.count - left.count),
    templates: [...templateMap.entries()]
      .map(([srNo, row]) => ({
        srNo,
        contacted: row.contacted,
        replied: row.replied,
        replyRate: rate(row.replied, row.contacted),
      }))
      .sort((left, right) => right.contacted - left.contacted)
      .slice(0, 12),
    quality: {
      missingIndustry,
      missingWebsite,
      missingName,
      missingDesignation,
      duplicates,
    },
  };

  if (user.role !== "ADMIN") {
    return summary;
  }

  const ownerGroups = await db.lead.groupBy({
    by: ["ownerId", "status"],
    where,
    _count: { _all: true },
  });
  const unusedOwnerGroups = await db.lead.groupBy({
    by: ["ownerId"],
    where: { ...where, ...unusedWhere() },
    _count: { _all: true },
  });
  const unusedIndustryGroups = await db.lead.groupBy({
    by: ["industry"],
    where: { ...where, ...unusedWhere() },
    _count: { _all: true },
  });
  const contactedOwnerGroups = await db.lead.groupBy({
    by: ["ownerId"],
    where: { ...where, ...contactedWhere() },
    _count: { _all: true },
  });

  const ownerIds = [...new Set(ownerGroups.map((row) => row.ownerId))];
  const users = ownerIds.length
    ? await db.user.findMany({
        where: { id: { in: ownerIds } },
        select: { id: true, name: true },
      })
    : [];
  const names = new Map(users.map((row) => [row.id, row.name]));
  const contactedByOwner = new Map(contactedOwnerGroups.map((row) => [row.ownerId, row._count._all]));
  const unusedByOwnerMap = new Map(unusedOwnerGroups.map((row) => [row.ownerId, row._count._all]));

  const executiveMap = new Map<string, ExecutiveRow>();
  for (const row of ownerGroups) {
    const current = executiveMap.get(row.ownerId) ?? {
      ownerId: row.ownerId,
      name: names.get(row.ownerId) ?? "Unknown",
      total: 0,
      unused: unusedByOwnerMap.get(row.ownerId) ?? 0,
      contacted: contactedByOwner.get(row.ownerId) ?? 0,
      replied: 0,
      replyRate: 0,
    };
    current.total += row._count._all;
    if (repliedStatuses.includes(row.status as (typeof repliedStatuses)[number])) {
      current.replied += row._count._all;
    }
    current.replyRate = rate(current.replied, current.contacted);
    executiveMap.set(row.ownerId, current);
  }

  const heatRows = await db.$queryRaw<{ weekday: number; hour: number; count: bigint }[]>`
    SELECT
      EXTRACT(DOW FROM "createdAt")::int AS weekday,
      EXTRACT(HOUR FROM "createdAt")::int AS hour,
      COUNT(*)::bigint AS count
    FROM "AuditLog"
    WHERE "createdAt" >= ${range.from}
      AND "createdAt" <= ${range.to}
    GROUP BY 1, 2
  `;

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 30);
  const inactive = await db.user.findMany({
    where: {
      isActive: true,
      OR: [{ lastLoginAt: null }, { lastLoginAt: { lt: cutoff } }],
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true, email: true, lastLoginAt: true },
  });

  summary.executives = [...executiveMap.values()].sort((left, right) => right.total - left.total);
  summary.heatmap = heatRows.map((row) => ({
    weekday: row.weekday,
    hour: row.hour,
    count: asCount(row.count),
  }));
  summary.inactiveUsers = inactive.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    lastLoginAt: row.lastLoginAt?.toISOString() ?? null,
  }));
  summary.unusedByOwner = unusedOwnerGroups
    .map((row) => ({
      key: row.ownerId,
      label: names.get(row.ownerId) ?? "Unknown",
      count: row._count._all,
    }))
    .sort((left, right) => right.count - left.count);
  summary.unusedByIndustry = topRows(
    unusedIndustryGroups.map((row) => ({
      key: labelOrUnknown(row.industry),
      count: row._count._all,
    })),
  );

  return summary;
}

export async function getAnalyticsTimeseries(
  user: LiveUser,
  query: AnalyticsQuery,
): Promise<{ range: { from: string; to: string }; points: TimeseriesPoint[] }> {
  const range = parseDateRange(query.from, query.to);
  const leadFilters = leadSql(user, query);
  const eventFilters = leadSql(user, query, "l");

  const [uploadRows, contactRows] = await Promise.all([
    getDb().$queryRaw<{ day: string; count: bigint }[]>`
      SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS day, COUNT(*)::bigint AS count
      FROM "Lead"
      WHERE "archivedAt" IS NULL
        AND "createdAt" >= ${range.from}
        AND "createdAt" <= ${range.to}
        ${leadFilters}
      GROUP BY 1
      ORDER BY 1
    `,
    getDb().$queryRaw<{ day: string; count: bigint }[]>`
      SELECT to_char(date_trunc('day', e."occurredAt"), 'YYYY-MM-DD') AS day, COUNT(*)::bigint AS count
      FROM "LeadEvent" e
      INNER JOIN "Lead" l ON l.id = e."leadId"
      WHERE e.type = 'CONTACTED'
        AND e."occurredAt" >= ${range.from}
        AND e."occurredAt" <= ${range.to}
        AND l."archivedAt" IS NULL
        ${eventFilters}
      GROUP BY 1
      ORDER BY 1
    `,
  ]);

  const uploads = new Map(uploadRows.map((row) => [row.day, asCount(row.count)]));
  const contacts = new Map(contactRows.map((row) => [row.day, asCount(row.count)]));

  return {
    range: { from: range.fromKey, to: range.toKey },
    points: eachDay(range).map((day) => ({
      day,
      uploads: uploads.get(day) ?? 0,
      contacts: contacts.get(day) ?? 0,
    })),
  };
}
