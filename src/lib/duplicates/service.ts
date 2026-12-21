import { Prisma, type Lead, type LeadStatus } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/auth/audit";
import type { LiveUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { classifyPair, type MatchLead } from "@/lib/duplicates/classify";
import { findPossiblePairs } from "@/lib/duplicates/possible";
import {
  isMergeable,
  kindRank,
  orderedPair,
  pairKey,
  type DuplicateKind,
  type MergeField,
} from "@/lib/duplicates/pair";
import {
  companyDomain,
  normalizeCompany,
  normalizeEmail,
  normalizeUrl,
  parseEmployeeCount,
} from "@/lib/leads/normalize";
import type { PublicLead } from "@/lib/leads/service";
import { can, scopeByRole } from "@/lib/permissions";
import { leadStatuses } from "@/lib/schemas/lead";
import type { DuplicateDismissInput, DuplicateMergeInput, DuplicateQuery } from "@/lib/schemas/duplicate";

export class DuplicateRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 400,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export type HiddenLead = {
  hidden: true;
  message: string;
};

export type DuplicateSide = PublicLead | HiddenLead;

export type DuplicatePairView = {
  key: string;
  kind: DuplicateKind;
  mergeable: boolean;
  dismissable: boolean;
  left: DuplicateSide;
  right: DuplicateSide;
};

export type MergeHistoryItem = {
  id: string;
  createdAt: string;
  mergedByName: string;
  survivingLeadId: string;
  survivingEmail: string;
  mergedLeadId: string;
  mergedEmail: string;
};

type LeadWithOwner = Lead & { owner: { name: string } };
type Candidate = { leftId: string; rightId: string };

const candidateLimit = 400;

function isHidden(side: DuplicateSide): side is HiddenLead {
  return "hidden" in side;
}

function toPublicLead(lead: LeadWithOwner): PublicLead {
  return {
    id: lead.id,
    firstName: lead.firstName,
    lastName: lead.lastName,
    companyName: lead.companyName,
    email: lead.email,
    industry: lead.industry,
    website: lead.website,
    employeeCountRaw: lead.employeeCountRaw,
    employeeMin: lead.employeeMin,
    employeeMax: lead.employeeMax,
    gapsFindings: lead.gapsFindings,
    poc: lead.poc,
    designation: lead.designation,
    pocLinkedin: lead.pocLinkedin,
    companyLinkedin: lead.companyLinkedin,
    possibleSolutions: lead.possibleSolutions,
    templateSrNo: lead.templateSrNo,
    ownerId: lead.ownerId,
    ownerName: lead.owner.name,
    status: lead.status,
    lastExportedAt: lead.lastExportedAt?.toISOString() ?? null,
    lastContactedAt: lead.lastContactedAt?.toISOString() ?? null,
    timesExported: lead.timesExported,
    timesContacted: lead.timesContacted,
    archivedAt: lead.archivedAt?.toISOString() ?? null,
    createdAt: lead.createdAt.toISOString(),
    updatedAt: lead.updatedAt.toISOString(),
  };
}

function laterDate(left: Date | null, right: Date | null): Date | null {
  if (!left) {
    return right;
  }
  if (!right) {
    return left;
  }
  return left > right ? left : right;
}

function blankToNull(value: string | null | undefined): string | null {
  return value?.trim() ? value.trim() : null;
}

function ownerPairSql(user: LiveUser): Prisma.Sql {
  if (user.role === "ADMIN") {
    return Prisma.empty;
  }
  return Prisma.sql`AND (a."ownerId" = ${user.id} OR b."ownerId" = ${user.id})`;
}

function personSql(alias: "a" | "b"): Prisma.Sql {
  return alias === "a"
    ? Prisma.sql`lower(trim(regexp_replace(coalesce(a."firstName", '') || ' ' || coalesce(a."lastName", ''), '\\s+', ' ', 'g')))`
    : Prisma.sql`lower(trim(regexp_replace(coalesce(b."firstName", '') || ' ' || coalesce(b."lastName", ''), '\\s+', ' ', 'g')))`;
}

async function exactCandidates(user: LiveUser): Promise<Candidate[]> {
  return getDb().$queryRaw<Candidate[]>`
    SELECT "leftId", "rightId" FROM (
      SELECT a.id AS "leftId", b.id AS "rightId"
      FROM "Lead" a
      INNER JOIN "Lead" b
        ON a.id < b.id
       AND a."normalizedEmail" = b."normalizedEmail"
      WHERE a."archivedAt" IS NULL
        AND b."archivedAt" IS NULL
        ${ownerPairSql(user)}
      UNION
      SELECT a.id AS "leftId", b.id AS "rightId"
      FROM "Lead" a
      INNER JOIN "Lead" b
        ON a.id < b.id
       AND a."pocLinkedin" = b."pocLinkedin"
      WHERE a."archivedAt" IS NULL
        AND b."archivedAt" IS NULL
        AND a."pocLinkedin" IS NOT NULL
        AND a."pocLinkedin" <> ''
        ${ownerPairSql(user)}
    ) exact_pairs
    LIMIT ${candidateLimit}
  `;
}

async function probableCandidates(user: LiveUser): Promise<Candidate[]> {
  return getDb().$queryRaw<Candidate[]>`
    SELECT a.id AS "leftId", b.id AS "rightId"
    FROM "Lead" a
    INNER JOIN LATERAL (
      SELECT b.id
      FROM "Lead" b
      WHERE b."companyDomain" = a."companyDomain"
        AND b.id <> a.id
        AND b."archivedAt" IS NULL
        AND ${personSql("a")} = ${personSql("b")}
        ${user.role === "ADMIN" ? Prisma.empty : Prisma.sql`AND (a."ownerId" = ${user.id} OR b."ownerId" = ${user.id})`}
      LIMIT 10
    ) b ON true
    WHERE a."archivedAt" IS NULL
      AND a."companyDomain" IS NOT NULL
      AND ${personSql("a")} <> ''
      ${user.role === "ADMIN" ? Prisma.empty : Prisma.sql`AND a."ownerId" = ${user.id}`}
    ORDER BY a."createdAt" DESC
    LIMIT ${candidateLimit}
  `;
}

async function possibleCandidates(user: LiveUser): Promise<Candidate[]> {
  const leads = await getDb().lead.findMany({
    where: { archivedAt: null },
    select: { id: true, ownerId: true, normalizedCompany: true, firstName: true, lastName: true },
  });
  const pairs = findPossiblePairs(leads, 2000);
  if (user.role === "ADMIN") {
    return pairs;
  }
  const owned = new Set(leads.filter((lead) => lead.ownerId === user.id).map((lead) => lead.id));
  return pairs.filter((pair) => owned.has(pair.leftId) || owned.has(pair.rightId));
}

async function sameCompanyCandidates(user: LiveUser): Promise<Candidate[]> {
  const leads = await getDb().lead.findMany({
    where: {
      archivedAt: null,
      companyDomain: { not: null },
      ...(user.role === "ADMIN" ? {} : { ownerId: user.id }),
    },
    select: { id: true, companyDomain: true, firstName: true, lastName: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
  const groups = new Map<string, typeof leads>();
  for (const lead of leads) {
    if (!lead.companyDomain) {
      continue;
    }
    const list = groups.get(lead.companyDomain) ?? [];
    if (list.length < 20) {
      list.push(lead);
      groups.set(lead.companyDomain, list);
    }
  }

  const pairs: Candidate[] = [];
  for (const list of groups.values()) {
    for (let leftIndex = 0; leftIndex < list.length; leftIndex += 1) {
      const left = list[leftIndex];
      if (!left) {
        continue;
      }
      for (let rightIndex = leftIndex + 1; rightIndex < list.length; rightIndex += 1) {
        const right = list[rightIndex];
        if (!right) {
          continue;
        }
        const leftName = `${left.firstName ?? ""} ${left.lastName ?? ""}`.trim().toLowerCase();
        const rightName = `${right.firstName ?? ""} ${right.lastName ?? ""}`.trim().toLowerCase();
        if (leftName === rightName) {
          continue;
        }
        pairs.push(
          left.id < right.id ? { leftId: left.id, rightId: right.id } : { leftId: right.id, rightId: left.id },
        );
        if (pairs.length >= candidateLimit) {
          return pairs;
        }
      }
    }
  }
  return pairs;
}

function toMatchLead(lead: Lead): MatchLead {
  return {
    normalizedEmail: lead.normalizedEmail,
    pocLinkedin: lead.pocLinkedin,
    companyDomain: lead.companyDomain,
    normalizedCompany: lead.normalizedCompany,
    firstName: lead.firstName,
    lastName: lead.lastName,
  };
}

function otherOwnerMessage(ownerName: string, lastContactedAt: Date | null): string {
  const contacted = lastContactedAt ? lastContactedAt.toISOString().slice(0, 10) : "never";
  return `Already exists, owned by ${ownerName}, last contacted ${contacted}`;
}

function visibleSide(user: LiveUser, lead: LeadWithOwner): DuplicateSide {
  if (user.role === "ADMIN" || lead.ownerId === user.id) {
    return toPublicLead(lead);
  }
  return { hidden: true, message: otherOwnerMessage(lead.owner.name, lead.lastContactedAt) };
}

async function dismissedKeys(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) {
    return new Set();
  }
  const rows = await getDb().duplicateDismissal.findMany({
    where: { OR: [{ leadLowId: { in: ids } }, { leadHighId: { in: ids } }] },
    select: { leadLowId: true, leadHighId: true },
  });
  return new Set(rows.map((row) => pairKey(row.leadLowId, row.leadHighId)));
}

export async function listDuplicates(user: LiveUser, query: DuplicateQuery) {
  const want = query.kind;
  const [exact, probable, possible, sameCompany] = await Promise.all([
    !want || want === "exact" || want === "probable" || want === "possible" ? exactCandidates(user) : Promise.resolve([]),
    !want || want === "probable" || want === "possible" || want === "same-company" ? probableCandidates(user) : Promise.resolve([]),
    !want || want === "possible" ? possibleCandidates(user) : Promise.resolve([]),
    !want || want === "same-company" ? sameCompanyCandidates(user) : Promise.resolve([]),
  ]);

  const ranked = new Map<string, { leftId: string; rightId: string; kind: DuplicateKind }>();
  const groups: Array<{ kind: DuplicateKind; rows: Candidate[] }> = [
    { kind: "exact", rows: exact },
    { kind: "probable", rows: probable },
    { kind: "possible", rows: possible },
    { kind: "same-company", rows: sameCompany },
  ];
  for (const group of groups) {
    for (const row of group.rows) {
      const key = pairKey(row.leftId, row.rightId);
      const current = ranked.get(key);
      if (!current || kindRank(group.kind) < kindRank(current.kind)) {
        ranked.set(key, { leftId: row.leftId, rightId: row.rightId, kind: group.kind });
      }
    }
  }

  const ids = [...new Set([...ranked.values()].flatMap((row) => [row.leftId, row.rightId]))];
  const dismissed = await dismissedKeys(ids);
  const leads = await getDb().lead.findMany({
    where: { id: { in: ids }, archivedAt: null },
    include: { owner: { select: { name: true } } },
  });
  const byId = new Map(leads.map((lead) => [lead.id, lead]));

  const pairs: Array<DuplicatePairView & { newestAt: number }> = [];
  for (const row of ranked.values()) {
    if (dismissed.has(pairKey(row.leftId, row.rightId))) {
      continue;
    }
    const left = byId.get(row.leftId);
    const right = byId.get(row.rightId);
    if (!left || !right) {
      continue;
    }
    const kind = classifyPair(toMatchLead(left), toMatchLead(right)) ?? row.kind;
    if (query.kind && kind !== query.kind) {
      continue;
    }
    const leftSide = visibleSide(user, left);
    const rightSide = visibleSide(user, right);
    if (isHidden(leftSide) && isHidden(rightSide)) {
      continue;
    }
    const bothVisible = !isHidden(leftSide) && !isHidden(rightSide);
    pairs.push({
      key: pairKey(left.id, right.id),
      kind,
      mergeable: bothVisible && isMergeable(kind),
      dismissable: bothVisible,
      left: leftSide,
      right: rightSide,
      newestAt: Math.max(left.createdAt.getTime(), right.createdAt.getTime()),
    });
  }

  pairs.sort(
    (left, right) =>
      kindRank(left.kind) - kindRank(right.kind) || right.newestAt - left.newestAt || left.key.localeCompare(right.key),
  );
  const total = pairs.length;
  const start = (query.page - 1) * query.pageSize;
  const page = pairs.slice(start, start + query.pageSize).map((pair) => ({
    key: pair.key,
    kind: pair.kind,
    mergeable: pair.mergeable,
    dismissable: pair.dismissable,
    left: pair.left,
    right: pair.right,
  }));
  const history = await listMergeHistory(user);

  return {
    pairs: page,
    history,
    meta: { total, page: query.page, pageSize: query.pageSize },
  };
}

export async function listMergeHistory(user: LiveUser): Promise<MergeHistoryItem[]> {
  const rows = await getDb().leadMerge.findMany({
    where:
      user.role === "ADMIN"
        ? {}
        : {
            OR: [{ mergedById: user.id }, { survivingLead: { ownerId: user.id } }],
          },
    include: {
      mergedBy: { select: { name: true } },
      survivingLead: { select: { email: true, ownerId: true } },
      mergedLead: { select: { email: true, ownerId: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return rows
    .filter((row) => user.role === "ADMIN" || row.survivingLead.ownerId === user.id || row.mergedById === user.id)
    .map((row) => ({
      id: row.id,
      createdAt: row.createdAt.toISOString(),
      mergedByName: row.mergedBy.name,
      survivingLeadId: row.survivingLeadId,
      survivingEmail: row.survivingLead.email,
      mergedLeadId: row.mergedLeadId,
      mergedEmail: user.role === "ADMIN" || row.mergedLead.ownerId === user.id ? row.mergedLead.email : "Hidden lead",
    }));
}

async function loadVisibleLead(user: LiveUser, id: string): Promise<LeadWithOwner> {
  const lead = await getDb().lead.findFirst({
    where: { id, archivedAt: null, ...scopeByRole(user) },
    include: { owner: { select: { name: true } } },
  });
  if (!lead) {
    throw new DuplicateRuleError("not_found", "That lead does not exist.", 404);
  }
  return lead;
}

function chosenValue(
  field: MergeField,
  fields: DuplicateMergeInput["fields"],
  surviving: LeadWithOwner,
): string | null {
  if (Object.prototype.hasOwnProperty.call(fields, field)) {
    return fields[field] ?? null;
  }
  const current = surviving[field];
  return typeof current === "string" ? current : current ?? null;
}

export async function mergeDuplicates(user: LiveUser, input: DuplicateMergeInput, ip: string | null) {
  if (input.survivingLeadId === input.mergedLeadId) {
    throw new DuplicateRuleError("invalid", "Choose two different leads.");
  }

  const surviving = await loadVisibleLead(user, input.survivingLeadId);
  const merged = await loadVisibleLead(user, input.mergedLeadId);
  if (surviving.ownerId !== merged.ownerId && user.role !== "ADMIN") {
    throw new DuplicateRuleError("forbidden", "Cross-owner merges are admin only.", 403);
  }

  const kind = classifyPair(toMatchLead(surviving), toMatchLead(merged));
  if (!kind || !isMergeable(kind)) {
    throw new DuplicateRuleError("invalid", "These leads are not a mergeable duplicate.");
  }

  const nextOwnerId = chosenValue("ownerId", input.fields, surviving) ?? surviving.ownerId;
  if (nextOwnerId !== surviving.ownerId && !can(user.role, "leads:reassign")) {
    throw new DuplicateRuleError("forbidden", "You cannot assign a lead to someone else.", 403);
  }
  if (nextOwnerId !== surviving.ownerId) {
    const owner = await getDb().user.findFirst({ where: { id: nextOwnerId, isActive: true } });
    if (!owner) {
      throw new DuplicateRuleError("invalid", "Choose an active owner.", 400, { ownerId: "Choose an active owner." });
    }
  }

  const nextStatusRaw = chosenValue("status", input.fields, surviving) ?? surviving.status;
  if (!leadStatuses.includes(nextStatusRaw as LeadStatus)) {
    throw new DuplicateRuleError("invalid", "Choose a valid status.", 400, { status: "Choose a valid status." });
  }
  const nextStatus = nextStatusRaw as LeadStatus;

  const nextEmail = normalizeEmail(chosenValue("email", input.fields, surviving) ?? surviving.email);
  const nextCompany = (chosenValue("companyName", input.fields, surviving) ?? surviving.companyName).trim();
  if (!nextCompany) {
    throw new DuplicateRuleError("invalid", "Company name is required.", 400, { companyName: "Company name is required." });
  }
  const nextWebsite = blankToNull(chosenValue("website", input.fields, surviving));
  const nextLinkedin = blankToNull(chosenValue("pocLinkedin", input.fields, surviving));
  const nextCompanyLinkedin = blankToNull(chosenValue("companyLinkedin", input.fields, surviving));
  const nextEmployees = blankToNull(chosenValue("employeeCountRaw", input.fields, surviving));
  const employees = parseEmployeeCount(nextEmployees);

  const conflict = await getDb().lead.findFirst({
    where: {
      archivedAt: null,
      id: { notIn: [surviving.id, merged.id] },
      OR: [
        { normalizedEmail: nextEmail },
        ...(nextLinkedin ? [{ pocLinkedin: normalizeUrl(nextLinkedin) }] : []),
      ],
    },
  });
  if (conflict) {
    throw new DuplicateRuleError("duplicate", "The merged email or LinkedIn already belongs to another lead.", 409);
  }

  const snapshot = {
    kind,
    surviving: toPublicLead(surviving),
    merged: toPublicLead(merged),
    fields: input.fields,
  };

  const updated = await getDb().$transaction(async (tx) => {
    await tx.leadEvent.updateMany({
      where: { leadId: merged.id },
      data: { leadId: surviving.id },
    });

    const mergedMembers = await tx.listMember.findMany({ where: { leadId: merged.id } });
    for (const member of mergedMembers) {
      const existing = await tx.listMember.findUnique({
        where: { listId_leadId: { listId: member.listId, leadId: surviving.id } },
      });
      if (existing) {
        await tx.listMember.delete({ where: { id: member.id } });
      } else {
        await tx.listMember.update({ where: { id: member.id }, data: { leadId: surviving.id } });
      }
    }

    const mergedExports = await tx.exportItem.findMany({ where: { leadId: merged.id } });
    for (const item of mergedExports) {
      const existing = await tx.exportItem.findUnique({
        where: { exportId_leadId: { exportId: item.exportId, leadId: surviving.id } },
      });
      if (existing) {
        await tx.exportItem.delete({ where: { id: item.id } });
      } else {
        await tx.exportItem.update({ where: { id: item.id }, data: { leadId: surviving.id } });
      }
    }

    await tx.importRow.updateMany({
      where: { matchedLeadId: merged.id },
      data: { matchedLeadId: surviving.id },
    });

    const lead = await tx.lead.update({
      where: { id: surviving.id },
      data: {
        firstName: blankToNull(chosenValue("firstName", input.fields, surviving)),
        lastName: blankToNull(chosenValue("lastName", input.fields, surviving)),
        companyName: nextCompany,
        email: nextEmail,
        industry: blankToNull(chosenValue("industry", input.fields, surviving)),
        website: nextWebsite ? normalizeUrl(nextWebsite) : null,
        employeeCountRaw: nextEmployees,
        employeeMin: employees.min,
        employeeMax: employees.max,
        gapsFindings: blankToNull(chosenValue("gapsFindings", input.fields, surviving)),
        poc: blankToNull(chosenValue("poc", input.fields, surviving)),
        designation: blankToNull(chosenValue("designation", input.fields, surviving)),
        pocLinkedin: nextLinkedin ? normalizeUrl(nextLinkedin) : null,
        companyLinkedin: nextCompanyLinkedin ? normalizeUrl(nextCompanyLinkedin) : null,
        possibleSolutions: blankToNull(chosenValue("possibleSolutions", input.fields, surviving)),
        templateSrNo: blankToNull(chosenValue("templateSrNo", input.fields, surviving)),
        status: nextStatus,
        ownerId: nextOwnerId,
        normalizedEmail: nextEmail,
        normalizedCompany: normalizeCompany(nextCompany),
        companyDomain: companyDomain(nextWebsite, nextEmail),
        lastExportedAt: laterDate(surviving.lastExportedAt, merged.lastExportedAt),
        lastContactedAt: laterDate(surviving.lastContactedAt, merged.lastContactedAt),
        timesExported: surviving.timesExported + merged.timesExported,
        timesContacted: surviving.timesContacted + merged.timesContacted,
      },
      include: { owner: { select: { name: true } } },
    });

    await tx.lead.update({
      where: { id: merged.id },
      data: { archivedAt: new Date() },
    });

    await tx.leadEvent.create({
      data: {
        leadId: surviving.id,
        userId: user.id,
        type: "MERGED",
        note: `Merged ${merged.email} into this lead.`,
      },
    });

    await tx.leadMerge.create({
      data: {
        survivingLeadId: surviving.id,
        mergedLeadId: merged.id,
        mergedById: user.id,
        snapshot,
      },
    });

    return lead;
  });

  await writeAudit({
    actorId: user.id,
    action: "LEAD_MERGED",
    entity: "Lead",
    entityId: surviving.id,
    before: { surviving: surviving.email, merged: merged.email },
    after: { email: updated.email, archivedLeadId: merged.id },
    ip,
  });

  return toPublicLead(updated);
}

export async function dismissDuplicate(user: LiveUser, input: DuplicateDismissInput, ip: string | null) {
  if (input.leftId === input.rightId) {
    throw new DuplicateRuleError("invalid", "Choose two different leads.");
  }
  const left = await loadVisibleLead(user, input.leftId);
  const right = await loadVisibleLead(user, input.rightId);
  const kind = classifyPair(toMatchLead(left), toMatchLead(right));
  if (!kind) {
    throw new DuplicateRuleError("invalid", "These leads are not a detected duplicate.");
  }

  const pair = orderedPair(left.id, right.id);
  const dismissal = await getDb().duplicateDismissal.upsert({
    where: { leadLowId_leadHighId: pair },
    update: { decidedById: user.id },
    create: { ...pair, decidedById: user.id },
  });

  await writeAudit({
    actorId: user.id,
    action: "DUPLICATE_DISMISSED",
    entity: "Lead",
    entityId: left.id,
    after: { leftId: left.id, rightId: right.id, kind },
    ip,
  });

  return { id: dismissal.id, ...pair };
}

export async function findMatchesForLead(user: LiveUser, lead: LeadWithOwner): Promise<DuplicatePairView[]> {
  const person = `${lead.firstName ?? ""} ${lead.lastName ?? ""}`.trim().toLowerCase();
  const possibleIds =
    person.length === 0
      ? []
      : (
          await getDb().$queryRaw<{ id: string }[]>`
            SELECT id FROM "Lead"
            WHERE "archivedAt" IS NULL
              AND id <> ${lead.id}
              AND "normalizedCompany" % ${lead.normalizedCompany}
              AND lower(trim(coalesce("firstName", '') || ' ' || coalesce("lastName", ''))) <> ''
              AND similarity("normalizedCompany", ${lead.normalizedCompany}) >= 0.8
              AND similarity(
                lower(trim(coalesce("firstName", '') || ' ' || coalesce("lastName", ''))),
                ${person}
              ) >= 0.8
            LIMIT 50
          `
        ).map((row) => row.id);

  const others = await getDb().lead.findMany({
    where: {
      archivedAt: null,
      id: { not: lead.id },
      OR: [
        { normalizedEmail: lead.normalizedEmail },
        ...(lead.pocLinkedin ? [{ pocLinkedin: lead.pocLinkedin }] : []),
        ...(lead.companyDomain ? [{ companyDomain: lead.companyDomain }] : []),
        { normalizedCompany: lead.normalizedCompany },
        ...(possibleIds.length > 0 ? [{ id: { in: possibleIds } }] : []),
      ],
    },
    include: { owner: { select: { name: true } } },
    take: 100,
  });

  const dismissed = await dismissedKeys([lead.id, ...others.map((item) => item.id)]);
  const pairs: DuplicatePairView[] = [];
  for (const other of others) {
    if (dismissed.has(pairKey(lead.id, other.id))) {
      continue;
    }
    const kind = classifyPair(toMatchLead(lead), toMatchLead(other));
    if (!kind) {
      continue;
    }
    if (kind === "same-company" && user.role !== "ADMIN" && other.ownerId !== user.id) {
      continue;
    }
    const leftSide = visibleSide(user, lead);
    const rightSide = visibleSide(user, other);
    const bothVisible = !isHidden(leftSide) && !isHidden(rightSide);
    pairs.push({
      key: pairKey(lead.id, other.id),
      kind,
      mergeable: bothVisible && isMergeable(kind),
      dismissable: bothVisible,
      left: leftSide,
      right: rightSide,
    });
  }
  return pairs.sort((left, right) => kindRank(left.kind) - kindRank(right.kind));
}
