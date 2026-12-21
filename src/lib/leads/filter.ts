import { Prisma } from "@/generated/prisma/client";
import type { LiveUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { findPossiblePairs } from "@/lib/duplicates/possible";
import { scopeByRole } from "@/lib/permissions";
import {
  emptyFilterDocument,
  operatorsFor,
  type FilterDocument,
  type FilterField,
  type FilterRule,
  type RangeValue,
} from "@/lib/schemas/filter";

export class FilterRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

const textFields = new Set<FilterField>([
  "firstName",
  "lastName",
  "companyName",
  "email",
  "industry",
  "website",
  "employeeCountRaw",
  "gapsFindings",
  "poc",
  "designation",
  "pocLinkedin",
  "companyLinkedin",
  "possibleSolutions",
  "templateSrNo",
]);

const numberFields = new Set<FilterField>([
  "employeeMin",
  "employeeMax",
  "timesContacted",
  "timesExported",
]);

const dateFields = new Set<FilterField>(["createdAt", "lastExportedAt", "lastContactedAt"]);

function startOfDay(date: Date): Date {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function endOfDay(date: Date): Date {
  const next = new Date(date);
  next.setHours(23, 59, 59, 999);
  return next;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function asString(value: FilterRule["value"]): string {
  if (typeof value === "number") {
    return String(value);
  }
  if (typeof value === "string") {
    return value.trim();
  }
  return "";
}

function asList(value: FilterRule["value"]): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => item.trim()).filter(Boolean);
  }
  return asString(value)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function asRange(value: FilterRule["value"]): RangeValue {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value;
  }
  return {};
}

function asNumber(value: FilterRule["value"]): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  const parsed = Number(asString(value));
  return Number.isFinite(parsed) ? parsed : null;
}

function emptyText(field: FilterField): Prisma.LeadWhereInput {
  return { OR: [{ [field]: null }, { [field]: "" }] };
}

function notEmptyText(field: FilterField): Prisma.LeadWhereInput {
  return { AND: [{ [field]: { not: null } }, { [field]: { not: "" } }] };
}

function textClause(field: FilterField, rule: FilterRule): Prisma.LeadWhereInput {
  const value = asString(rule.value);
  switch (rule.op) {
    case "is":
      return { [field]: { equals: value, mode: "insensitive" } };
    case "is_not":
      return { NOT: { [field]: { equals: value, mode: "insensitive" } } };
    case "contains":
      return { [field]: { contains: value, mode: "insensitive" } };
    case "starts_with":
      return { [field]: { startsWith: value, mode: "insensitive" } };
    case "in_list":
      return { [field]: { in: asList(rule.value), mode: "insensitive" } };
    case "empty":
      return emptyText(field);
    case "not_empty":
      return notEmptyText(field);
    default:
      throw new FilterRuleError("invalid", `Operator ${rule.op} is not valid for ${field}.`);
  }
}

function numberClause(field: FilterField, rule: FilterRule): Prisma.LeadWhereInput {
  if (rule.op === "empty") {
    return { [field]: null };
  }
  if (rule.op === "not_empty") {
    return { [field]: { not: null } };
  }
  if (rule.op === "between") {
    const range = asRange(rule.value);
    const from = range.from ? Number(range.from) : null;
    const to = range.to ? Number(range.to) : null;
    const clause: Prisma.IntNullableFilter | Prisma.IntFilter = {};
    if (from !== null && Number.isFinite(from)) {
      clause.gte = from;
    }
    if (to !== null && Number.isFinite(to)) {
      clause.lte = to;
    }
    return { [field]: clause };
  }
  const value = asNumber(rule.value);
  if (value === null) {
    throw new FilterRuleError("invalid", `Enter a number for ${field}.`);
  }
  if (rule.op === "is") {
    return { [field]: value };
  }
  if (rule.op === "is_not") {
    return { NOT: { [field]: value } };
  }
  throw new FilterRuleError("invalid", `Operator ${rule.op} is not valid for ${field}.`);
}

function dateClause(field: FilterField, rule: FilterRule): Prisma.LeadWhereInput {
  const now = new Date();
  if (rule.op === "never") {
    return { [field]: null };
  }
  if (rule.op === "today") {
    return { [field]: { gte: startOfDay(now), lte: endOfDay(now) } };
  }
  if (rule.op === "last_7") {
    return { [field]: { gte: startOfDay(addDays(now, -6)), lte: endOfDay(now) } };
  }
  if (rule.op === "last_30") {
    return { [field]: { gte: startOfDay(addDays(now, -29)), lte: endOfDay(now) } };
  }
  if (rule.op === "this_month") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { [field]: { gte: startOfDay(start), lte: endOfDay(now) } };
  }
  if (rule.op === "custom_range") {
    const range = asRange(rule.value);
    const clause: Prisma.DateTimeNullableFilter = {};
    if (range.from) {
      clause.gte = startOfDay(new Date(range.from));
    }
    if (range.to) {
      clause.lte = endOfDay(new Date(range.to));
    }
    return { [field]: clause };
  }
  throw new FilterRuleError("invalid", `Operator ${rule.op} is not valid for ${field}.`);
}

function enumClause(field: "status" | "ownerId" | "importBatchId", rule: FilterRule): Prisma.LeadWhereInput {
  if (rule.op === "empty") {
    return { [field]: null };
  }
  if (rule.op === "not_empty") {
    return { [field]: { not: null } };
  }
  if (rule.op === "in_list") {
    return { [field]: { in: asList(rule.value) } };
  }
  const value = asString(rule.value);
  if (rule.op === "is") {
    return { [field]: value };
  }
  if (rule.op === "is_not") {
    return { NOT: { [field]: value } };
  }
  throw new FilterRuleError("invalid", `Operator ${rule.op} is not valid for ${field}.`);
}

async function duplicateLeadIds(user: LiveUser): Promise<string[]> {
  const ownerSql =
    user.role === "ADMIN" ? Prisma.empty : Prisma.sql`AND "ownerId" = ${user.id}`;
  const emailRows = await getDb().$queryRaw<{ id: string }[]>`
    SELECT id FROM "Lead"
    WHERE "archivedAt" IS NULL
    ${ownerSql}
    AND "normalizedEmail" IN (
      SELECT "normalizedEmail" FROM "Lead"
      WHERE "archivedAt" IS NULL
      ${ownerSql}
      GROUP BY "normalizedEmail"
      HAVING COUNT(*) > 1
    )
  `;
  const linkedinRows = await getDb().$queryRaw<{ id: string }[]>`
    SELECT id FROM "Lead"
    WHERE "archivedAt" IS NULL
    AND "pocLinkedin" IS NOT NULL
    AND "pocLinkedin" <> ''
    ${ownerSql}
    AND "pocLinkedin" IN (
      SELECT "pocLinkedin" FROM "Lead"
      WHERE "archivedAt" IS NULL
      AND "pocLinkedin" IS NOT NULL
      AND "pocLinkedin" <> ''
      ${ownerSql}
      GROUP BY "pocLinkedin"
      HAVING COUNT(*) > 1
    )
  `;
  const nameRows = await getDb().$queryRaw<{ id: string }[]>`
    SELECT id FROM "Lead"
    WHERE "archivedAt" IS NULL
    AND "companyDomain" IS NOT NULL
    ${ownerSql}
    AND ("companyDomain", lower(coalesce("firstName", '') || ' ' || coalesce("lastName", ''))) IN (
      SELECT "companyDomain", lower(coalesce("firstName", '') || ' ' || coalesce("lastName", ''))
      FROM "Lead"
      WHERE "archivedAt" IS NULL
      AND "companyDomain" IS NOT NULL
      ${ownerSql}
      GROUP BY "companyDomain", lower(coalesce("firstName", '') || ' ' || coalesce("lastName", ''))
      HAVING COUNT(*) > 1
    )
  `;
  const possibleLeads = await getDb().lead.findMany({
    where: { archivedAt: null, ...(user.role === "ADMIN" ? {} : { ownerId: user.id }) },
    select: { id: true, normalizedCompany: true, firstName: true, lastName: true },
  });
  const possibleIds = findPossiblePairs(possibleLeads, 5000).flatMap((pair) => [pair.leftId, pair.rightId]);
  return [...new Set([...emailRows, ...linkedinRows, ...nameRows, ...possibleIds.map((id) => ({ id }))].map((row) => row.id))];
}

async function suppressedWhere(): Promise<Prisma.LeadWhereInput> {
  const rows = await getDb().suppression.findMany({ select: { value: true, type: true } });
  const emails = rows.filter((row) => row.type === "EMAIL").map((row) => row.value.toLowerCase());
  const domains = rows.filter((row) => row.type === "DOMAIN").map((row) => row.value.toLowerCase());
  const clauses: Prisma.LeadWhereInput[] = [];
  if (emails.length > 0) {
    clauses.push({ normalizedEmail: { in: emails } });
  }
  if (domains.length > 0) {
    clauses.push({ companyDomain: { in: domains } });
    for (const domain of domains) {
      clauses.push({ email: { endsWith: `@${domain}` } });
    }
  }
  if (clauses.length === 0) {
    return { id: { in: [] } };
  }
  return { OR: clauses };
}

async function listMembershipWhere(
  user: LiveUser,
  listId: string,
  visited: Set<string>,
): Promise<Prisma.LeadWhereInput> {
  if (visited.has(listId)) {
    throw new FilterRuleError("invalid", "A smart list cannot include itself.");
  }
  const list = await getDb().list.findFirst({
    where: { id: listId, archivedAt: null, ...scopeByRole(user) },
  });
  if (!list) {
    throw new FilterRuleError("not_found", "That list is not available.", 404);
  }
  if (list.type === "STATIC") {
    return { listMembers: { some: { listId: list.id } } };
  }
  const nextVisited = new Set(visited);
  nextVisited.add(list.id);
  const nested = parseStoredFilter(list.filterJson);
  return buildFilterWhere(user, nested, nextVisited);
}

function parseStoredFilter(value: Prisma.JsonValue | null): FilterDocument {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return emptyFilterDocument;
  }
  return value as FilterDocument;
}

async function ruleWhere(
  user: LiveUser,
  rule: FilterRule,
  visited: Set<string>,
): Promise<Prisma.LeadWhereInput> {
  if (!operatorsFor(rule.field).includes(rule.op)) {
    throw new FilterRuleError("invalid", `Operator ${rule.op} is not valid for ${rule.field}.`);
  }
  if (rule.field === "ownerId" && user.role !== "ADMIN") {
    return {};
  }
  if (textFields.has(rule.field)) {
    return textClause(rule.field, rule);
  }
  if (numberFields.has(rule.field)) {
    return numberClause(rule.field, rule);
  }
  if (dateFields.has(rule.field)) {
    return dateClause(rule.field, rule);
  }
  if (rule.field === "status" || rule.field === "ownerId" || rule.field === "importBatchId") {
    return enumClause(rule.field, rule);
  }
  if (rule.field === "listId") {
    const ids = rule.op === "in_list" ? asList(rule.value) : [asString(rule.value)].filter(Boolean);
    if (rule.op === "empty") {
      return { listMembers: { none: {} } };
    }
    if (rule.op === "not_empty") {
      return { listMembers: { some: {} } };
    }
    const memberships = await Promise.all(ids.map((id) => listMembershipWhere(user, id, visited)));
    if (rule.op === "is_not") {
      return { NOT: { OR: memberships } };
    }
    return memberships.length === 1 ? memberships[0] ?? {} : { OR: memberships };
  }
  if (rule.field === "duplicate") {
    const ids = await duplicateLeadIds(user);
    const flagged = asString(rule.value) !== "false";
    return flagged ? { id: { in: ids } } : { id: { notIn: ids } };
  }
  if (rule.field === "suppressed") {
    const suppressed = await suppressedWhere();
    const flagged = asString(rule.value) !== "false";
    return flagged ? suppressed : { NOT: suppressed };
  }
  throw new FilterRuleError("invalid", `Field ${rule.field} cannot be filtered.`);
}

export async function buildFilterWhere(
  user: LiveUser,
  document: FilterDocument,
  visited: Set<string> = new Set(),
): Promise<Prisma.LeadWhereInput> {
  const groupClauses: Prisma.LeadWhereInput[] = [];
  for (const group of document.groups) {
    const rules: Prisma.LeadWhereInput[] = [];
    for (const rule of group.rules) {
      rules.push(await ruleWhere(user, rule, visited));
    }
    if (rules.length === 0) {
      continue;
    }
    groupClauses.push(group.combinator === "OR" ? { OR: rules } : { AND: rules });
  }

  const clauses: Prisma.LeadWhereInput[] = [];
  if (document.search?.trim()) {
    const search = document.search.trim();
    clauses.push({
      OR: [
        { firstName: { contains: search, mode: "insensitive" } },
        { lastName: { contains: search, mode: "insensitive" } },
        { companyName: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { website: { contains: search, mode: "insensitive" } },
        { poc: { contains: search, mode: "insensitive" } },
      ],
    });
  }
  if (groupClauses.length > 0) {
    clauses.push(document.combinator === "OR" ? { OR: groupClauses } : { AND: groupClauses });
  }
  if (clauses.length === 0) {
    return {};
  }
  return { AND: clauses };
}

export async function buildLeadWhere(
  user: LiveUser,
  input: {
    archived: "0" | "1";
    q?: string;
    filter?: FilterDocument;
    listId?: string;
  },
): Promise<Prisma.LeadWhereInput> {
  const document: FilterDocument = {
    ...(input.filter ?? emptyFilterDocument),
    search: input.q?.trim() || input.filter?.search,
  };
  const clauses: Prisma.LeadWhereInput[] = [
    scopeByRole(user),
    { archivedAt: input.archived === "1" ? { not: null } : null },
    await buildFilterWhere(user, document),
  ];
  if (input.listId) {
    clauses.push(await listMembershipWhere(user, input.listId, new Set()));
  }
  return { AND: clauses };
}
