import type { Lead, LeadStatus, Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/auth/audit";
import type { LiveUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import {
  companyDomain,
  normalizeCompany,
  normalizeEmail,
  normalizeUrl,
  parseEmployeeCount,
} from "@/lib/leads/normalize";
import { findMatchesForLead } from "@/lib/duplicates/service";
import { can, scopeByRole } from "@/lib/permissions";
import { buildLeadWhere, FilterRuleError } from "@/lib/leads/filter";
import { leadSortFields, type LeadBulkInput, type LeadPatchInput, type LeadQuery, type LeadWriteInput } from "@/lib/schemas/lead";
import { parseFilterDocument } from "@/lib/schemas/filter";

export class LeadRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 400,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export type PublicLead = {
  id: string;
  firstName: string | null;
  lastName: string | null;
  companyName: string;
  email: string;
  industry: string | null;
  website: string | null;
  employeeCountRaw: string | null;
  employeeMin: number | null;
  employeeMax: number | null;
  gapsFindings: string | null;
  poc: string | null;
  designation: string | null;
  pocLinkedin: string | null;
  companyLinkedin: string | null;
  possibleSolutions: string | null;
  templateSrNo: string | null;
  ownerId: string;
  ownerName: string;
  status: LeadStatus;
  lastExportedAt: string | null;
  lastContactedAt: string | null;
  timesExported: number;
  timesContacted: number;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type LeadWithOwner = Lead & { owner: { name: string } };

export function toPublicLead(lead: LeadWithOwner): PublicLead {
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

function blankToNull(value: string | undefined): string | null {
  return value?.trim() ? value.trim() : null;
}

function parseOccurredAt(value: string): Date {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (dateOnly) {
    return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
  }
  return new Date(value);
}

function derivedFields(input: {
  email: string;
  companyName: string;
  website?: string | null;
  employeeCountRaw?: string | null;
  pocLinkedin?: string | null;
  companyLinkedin?: string | null;
}) {
  const email = normalizeEmail(input.email);
  const employees = parseEmployeeCount(input.employeeCountRaw);
  return {
    email,
    normalizedEmail: email,
    companyName: input.companyName.trim(),
    normalizedCompany: normalizeCompany(input.companyName),
    website: input.website ? normalizeUrl(input.website) : null,
    companyDomain: companyDomain(input.website, email),
    employeeCountRaw: blankToNull(input.employeeCountRaw ?? undefined),
    employeeMin: employees.min,
    employeeMax: employees.max,
    pocLinkedin: input.pocLinkedin ? normalizeUrl(input.pocLinkedin) : null,
    companyLinkedin: input.companyLinkedin ? normalizeUrl(input.companyLinkedin) : null,
  };
}

function scopedWhere(user: LiveUser, extra: Prisma.LeadWhereInput = {}): Prisma.LeadWhereInput {
  return { ...scopeByRole(user), ...extra };
}

async function findScopedLead(user: LiveUser, id: string, includeArchived = false) {
  return getDb().lead.findFirst({
    where: scopedWhere(user, includeArchived ? { id } : { id, archivedAt: null }),
    include: { owner: { select: { name: true } } },
  });
}

function parseSorts(query: LeadQuery): Prisma.LeadOrderByWithRelationInput[] {
  if (query.sorts?.trim()) {
    const parsed = query.sorts.split(",").flatMap((part) => {
      const [field, dir] = part.split(":");
      if (!field || !leadSortFields.includes(field as (typeof leadSortFields)[number])) {
        return [];
      }
      return [{ [field]: dir === "asc" ? "asc" : "desc" } satisfies Prisma.LeadOrderByWithRelationInput];
    });
    if (parsed.length > 0) {
      return parsed;
    }
  }
  return [{ [query.sort]: query.dir }];
}

async function leadWhereFromQuery(user: LiveUser, query: Pick<LeadQuery, "archived" | "q" | "filter" | "listId">) {
  if (query.archived === "1" && user.role !== "ADMIN") {
    throw new LeadRuleError("forbidden", "Only an admin can view archived leads.", 403);
  }
  try {
    return await buildLeadWhere(user, {
      archived: query.archived ?? "0",
      q: query.q,
      filter: parseFilterDocument(query.filter),
      listId: query.listId,
    });
  } catch (error) {
    if (error instanceof FilterRuleError) {
      throw new LeadRuleError(error.code, error.message, error.status);
    }
    if (error instanceof SyntaxError) {
      throw new LeadRuleError("invalid", "Check the filter.", 400);
    }
    throw error;
  }
}

export async function listLeads(user: LiveUser, query: LeadQuery) {
  const where = await leadWhereFromQuery(user, query);
  const [total, rows] = await Promise.all([
    getDb().lead.count({ where }),
    getDb().lead.findMany({
      where,
      include: { owner: { select: { name: true } } },
      orderBy: parseSorts(query),
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
  ]);

  return {
    leads: rows.map(toPublicLead),
    meta: {
      total,
      page: query.page,
      pageSize: query.pageSize,
      pageCount: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

export async function listMatchingLeadIds(user: LiveUser, query: Pick<LeadQuery, "archived" | "q" | "filter" | "listId">) {
  const where = await leadWhereFromQuery(user, { archived: query.archived ?? "0", q: query.q, filter: query.filter, listId: query.listId });
  const rows = await getDb().lead.findMany({
    where,
    select: { id: true },
    orderBy: { updatedAt: "desc" },
  });
  return rows.map((row) => row.id);
}

export async function getLeadDetail(user: LiveUser, id: string) {
  const lead = await findScopedLead(user, id, user.role === "ADMIN");
  if (!lead) {
    return null;
  }

  const events = await getDb().leadEvent.findMany({
    where: { leadId: lead.id },
    include: { user: { select: { name: true } } },
    orderBy: { occurredAt: "desc" },
    take: 50,
  });

  const duplicates = await findVisibleDuplicates(user, lead);
  const lists = await listsForLead(user, lead.id);

  return {
    lead: toPublicLead(lead),
    events: events.map((event) => ({
      id: event.id,
      type: event.type,
      note: event.note,
      actorName: event.user.name,
      occurredAt: event.occurredAt.toISOString(),
    })),
    lists,
    duplicates,
  };
}

async function listsForLead(user: LiveUser, leadId: string) {
  const staticLists = await getDb().listMember.findMany({
    where: { leadId, list: { archivedAt: null, ...scopeByRole(user) } },
    include: { list: { select: { id: true, name: true } } },
  });
  const smartLists = await getDb().list.findMany({
    where: { type: "SMART", archivedAt: null, ...scopeByRole(user) },
    select: { id: true, name: true, filterJson: true },
  });
  const matchedSmart: { id: string; name: string }[] = [];
  for (const list of smartLists) {
    const where = await buildLeadWhere(user, {
      archived: "0",
      filter: parseFilterDocument(
        list.filterJson && typeof list.filterJson === "object" ? JSON.stringify(list.filterJson) : undefined,
      ),
    });
    const match = await getDb().lead.findFirst({
      where: { AND: [where, { id: leadId }] },
      select: { id: true },
    });
    if (match) {
      matchedSmart.push({ id: list.id, name: list.name });
    }
  }
  return [...staticLists.map((row) => row.list), ...matchedSmart];
}

type DuplicateNotice =
  | {
      kind: "owned";
      id: string;
      email: string;
      companyName: string;
      match: string;
    }
  | {
      kind: "other-owner";
      message: string;
    }
  | {
      kind: "same-company";
      message: string;
    };

async function findExactMatch(input: {
  email?: string;
  pocLinkedin?: string;
  excludeId?: string;
}) {
  const email = input.email ? normalizeEmail(input.email) : null;
  const linkedin = input.pocLinkedin ? normalizeUrl(input.pocLinkedin) : null;
  if (!email && !linkedin) {
    return null;
  }

  return getDb().lead.findFirst({
    where: {
      archivedAt: null,
      ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
      OR: [
        ...(email ? [{ normalizedEmail: email }] : []),
        ...(linkedin ? [{ pocLinkedin: linkedin }] : []),
      ],
    },
    include: { owner: { select: { name: true } } },
  });
}

function otherOwnerMessage(ownerName: string, lastContactedAt: Date | null): string {
  const contacted = lastContactedAt ? lastContactedAt.toISOString().slice(0, 10) : "never";
  return `Already exists, owned by ${ownerName}, last contacted ${contacted}`;
}

export async function checkDuplicates(
  user: LiveUser,
  input: { email?: string; website?: string; pocLinkedin?: string; companyLinkedin?: string; excludeId?: string },
): Promise<DuplicateNotice[]> {
  const notices: DuplicateNotice[] = [];
  const exact = await findExactMatch(input);
  if (exact) {
    if (exact.ownerId === user.id || user.role === "ADMIN") {
      notices.push({
        kind: "owned",
        id: exact.id,
        email: exact.email,
        companyName: exact.companyName,
        match: exact.normalizedEmail === (input.email ? normalizeEmail(input.email) : "") ? "email" : "linkedin",
      });
    } else {
      notices.push({
        kind: "other-owner",
        message: otherOwnerMessage(exact.owner.name, exact.lastContactedAt),
      });
    }
  }

  const domain = companyDomain(input.website, input.email);
  if (domain) {
    const sameCompany = await getDb().lead.findFirst({
      where: scopedWhere(user, {
        archivedAt: null,
        companyDomain: domain,
        ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
        ...(exact ? { id: { not: exact.id } } : {}),
      }),
      select: { companyName: true },
    });
    if (sameCompany) {
      notices.push({
        kind: "same-company",
        message: `Same company domain as ${sameCompany.companyName}.`,
      });
    }
  }

  return notices;
}

async function findVisibleDuplicates(user: LiveUser, lead: LeadWithOwner): Promise<DuplicateNotice[]> {
  const pairs = await findMatchesForLead(user, lead);
  const notices: DuplicateNotice[] = [];
  for (const pair of pairs) {
    const other = !("hidden" in pair.left) && pair.left.id === lead.id ? pair.right : pair.left;
    if ("hidden" in other) {
      notices.push({ kind: "other-owner", message: other.message });
      continue;
    }
    if (pair.kind === "same-company") {
      notices.push({
        kind: "same-company",
        message: `Same company as ${other.companyName} · ${other.email}.`,
      });
      continue;
    }
    notices.push({
      kind: "owned",
      id: other.id,
      email: other.email,
      companyName: other.companyName,
      match: pair.kind,
    });
  }
  return notices;
}

async function assertNoExactDuplicate(user: LiveUser, input: { email: string; pocLinkedin?: string; excludeId?: string }) {
  const exact = await findExactMatch(input);
  if (!exact) {
    return;
  }
  if (exact.ownerId !== user.id && user.role !== "ADMIN") {
    throw new LeadRuleError("duplicate", otherOwnerMessage(exact.owner.name, exact.lastContactedAt), 409);
  }
  throw new LeadRuleError("duplicate", "This lead already exists.", 409, { email: "This email or LinkedIn is already on a lead." });
}

async function resolveOwnerId(user: LiveUser, ownerId: string | undefined): Promise<string> {
  if (!ownerId || ownerId === user.id) {
    return user.id;
  }
  if (!can(user.role, "leads:reassign")) {
    throw new LeadRuleError("forbidden", "You cannot assign a lead to someone else.", 403);
  }
  const owner = await getDb().user.findFirst({ where: { id: ownerId, isActive: true } });
  if (!owner) {
    throw new LeadRuleError("invalid", "Choose an active owner.", 400, { ownerId: "Choose an active owner." });
  }
  return owner.id;
}

export async function createLead(user: LiveUser, input: LeadWriteInput, ip: string | null) {
  await assertNoExactDuplicate(user, { email: input.email, pocLinkedin: input.pocLinkedin });
  const ownerId = await resolveOwnerId(user, input.ownerId);
  const derived = derivedFields(input);

  const lead = await getDb().lead.create({
    data: {
      firstName: blankToNull(input.firstName),
      lastName: blankToNull(input.lastName),
      industry: blankToNull(input.industry),
      gapsFindings: blankToNull(input.gapsFindings),
      poc: blankToNull(input.poc),
      designation: blankToNull(input.designation),
      possibleSolutions: blankToNull(input.possibleSolutions),
      templateSrNo: blankToNull(input.templateSrNo),
      status: input.status ?? "NEW",
      ownerId,
      ...derived,
    },
    include: { owner: { select: { name: true } } },
  });

  await getDb().leadEvent.create({
    data: { leadId: lead.id, userId: user.id, type: "CREATED", note: "Lead added manually." },
  });
  await writeAudit({
    actorId: user.id,
    action: "LEAD_CREATED",
    entity: "Lead",
    entityId: lead.id,
    after: { email: lead.email, companyName: lead.companyName, ownerId: lead.ownerId },
    ip,
  });

  return toPublicLead(lead);
}

export async function updateLead(user: LiveUser, id: string, input: LeadPatchInput, ip: string | null) {
  const current = await findScopedLead(user, id, user.role === "ADMIN");
  if (!current) {
    throw new LeadRuleError("not_found", "That lead does not exist.", 404);
  }
  if (current.archivedAt && user.role !== "ADMIN") {
    throw new LeadRuleError("not_found", "That lead does not exist.", 404);
  }

  const nextEmail = input.email ?? current.email;
  const nextLinkedin = input.pocLinkedin ?? current.pocLinkedin ?? undefined;
  if (input.email || input.pocLinkedin) {
    await assertNoExactDuplicate(user, { email: nextEmail, pocLinkedin: nextLinkedin, excludeId: current.id });
  }

  let ownerId = current.ownerId;
  if (input.ownerId && input.ownerId !== current.ownerId) {
    ownerId = await resolveOwnerId(user, input.ownerId);
  }

  const merged = {
    email: nextEmail,
    companyName: input.companyName ?? current.companyName,
    website: input.website ?? current.website,
    employeeCountRaw: input.employeeCountRaw ?? current.employeeCountRaw,
    pocLinkedin: nextLinkedin,
    companyLinkedin: input.companyLinkedin ?? current.companyLinkedin,
  };
  const derived = derivedFields(merged);

  const lead = await getDb().lead.update({
    where: { id: current.id },
    data: {
      ...(input.firstName !== undefined ? { firstName: blankToNull(input.firstName) } : {}),
      ...(input.lastName !== undefined ? { lastName: blankToNull(input.lastName) } : {}),
      ...(input.industry !== undefined ? { industry: blankToNull(input.industry) } : {}),
      ...(input.gapsFindings !== undefined ? { gapsFindings: blankToNull(input.gapsFindings) } : {}),
      ...(input.poc !== undefined ? { poc: blankToNull(input.poc) } : {}),
      ...(input.designation !== undefined ? { designation: blankToNull(input.designation) } : {}),
      ...(input.possibleSolutions !== undefined ? { possibleSolutions: blankToNull(input.possibleSolutions) } : {}),
      ...(input.templateSrNo !== undefined ? { templateSrNo: blankToNull(input.templateSrNo) } : {}),
      ...(input.status ? { status: input.status } : {}),
      ownerId,
      ...derived,
    },
    include: { owner: { select: { name: true } } },
  });

  const eventType = ownerId !== current.ownerId ? "REASSIGNED" : input.status && input.status !== current.status ? "STATUS_CHANGED" : "UPDATED";
  await getDb().leadEvent.create({
    data: {
      leadId: lead.id,
      userId: user.id,
      type: eventType,
      note: eventType === "REASSIGNED" ? `Owner changed to ${lead.owner.name}.` : "Lead updated.",
      templateSrNo: lead.templateSrNo,
    },
  });
  await writeAudit({
    actorId: user.id,
    action: "LEAD_UPDATED",
    entity: "Lead",
    entityId: lead.id,
    before: { email: current.email, status: current.status, ownerId: current.ownerId },
    after: { email: lead.email, status: lead.status, ownerId: lead.ownerId },
    ip,
  });

  if (lead.status === "BOUNCED" || lead.status === "UNSUBSCRIBED") {
    const { suppressLeadEmail } = await import("@/lib/suppression/service");
    await suppressLeadEmail(user, lead.email, lead.status === "BOUNCED" ? "Bounce" : "Unsubscribe");
  }

  return toPublicLead(lead);
}

export async function archiveLead(user: LiveUser, id: string, ip: string | null) {
  const current = await findScopedLead(user, id);
  if (!current) {
    throw new LeadRuleError("not_found", "That lead does not exist.", 404);
  }
  const lead = await getDb().lead.update({
    where: { id: current.id },
    data: { archivedAt: new Date() },
    include: { owner: { select: { name: true } } },
  });
  await getDb().leadEvent.create({
    data: { leadId: lead.id, userId: user.id, type: "ARCHIVED", note: "Lead archived." },
  });
  await writeAudit({
    actorId: user.id,
    action: "LEAD_ARCHIVED",
    entity: "Lead",
    entityId: lead.id,
    ip,
  });
  return toPublicLead(lead);
}

export async function restoreLead(user: LiveUser, id: string, ip: string | null) {
  if (!can(user.role, "leads:restore")) {
    throw new LeadRuleError("forbidden", "Only an admin can restore a lead.", 403);
  }
  const current = await getDb().lead.findFirst({
    where: { id, archivedAt: { not: null } },
    include: { owner: { select: { name: true } } },
  });
  if (!current) {
    throw new LeadRuleError("not_found", "That lead does not exist.", 404);
  }
  const lead = await getDb().lead.update({
    where: { id },
    data: { archivedAt: null },
    include: { owner: { select: { name: true } } },
  });
  await getDb().leadEvent.create({
    data: { leadId: lead.id, userId: user.id, type: "RESTORED", note: "Lead restored." },
  });
  await writeAudit({
    actorId: user.id,
    action: "LEAD_RESTORED",
    entity: "Lead",
    entityId: lead.id,
    ip,
  });
  return toPublicLead(lead);
}

export async function bulkLeads(user: LiveUser, input: LeadBulkInput, ip: string | null) {
  const ids = input.match
    ? await listMatchingLeadIds(user, {
        archived: input.match.archived ?? "0",
        q: input.match.q,
        filter: input.match.filter,
        listId: input.match.listId,
      })
    : (input.ids ?? []);
  if (ids.length === 0) {
    throw new LeadRuleError("invalid", "Select at least one lead.", 400);
  }
  const leads = await getDb().lead.findMany({
    where: scopedWhere(user, { id: { in: ids } }),
    select: { id: true, archivedAt: true },
  });
  if (leads.length !== ids.length) {
    throw new LeadRuleError("not_found", "One or more leads are not available.", 404);
  }

  if (input.action === "archive") {
    for (const lead of leads) {
      if (!lead.archivedAt) {
        await archiveLead(user, lead.id, ip);
      }
    }
  } else if (input.action === "restore") {
    for (const lead of leads) {
      await restoreLead(user, lead.id, ip);
    }
  } else if (input.action === "purge") {
    if (!can(user.role, "leads:purge")) {
      throw new LeadRuleError("forbidden", "Only an admin can purge a lead.", 403);
    }
    const archived = leads.filter((lead) => lead.archivedAt);
    if (archived.length !== leads.length) {
      throw new LeadRuleError("invalid", "Archive a lead before purging it.", 400);
    }
    await getDb().lead.deleteMany({ where: { id: { in: ids } } });
    await writeAudit({
      actorId: user.id,
      action: "LEAD_PURGED",
      entity: "Lead",
      after: { ids },
      ip,
    });
  } else if (input.action === "status") {
    if (!input.status) {
      throw new LeadRuleError("invalid", "Choose a status.", 400);
    }
    for (const lead of leads) {
      await updateLead(user, lead.id, { status: input.status }, ip);
    }
  } else if (input.action === "assign") {
    if (!input.ownerId) {
      throw new LeadRuleError("invalid", "Choose an owner.", 400);
    }
    for (const lead of leads) {
      await updateLead(user, lead.id, { ownerId: input.ownerId }, ip);
    }
  } else if (input.action === "edit") {
    if (!input.fields) {
      throw new LeadRuleError("invalid", "Choose fields to update.", 400);
    }
    for (const lead of leads) {
      await updateLead(user, lead.id, input.fields, ip);
    }
  }

  return { updated: ids.length };
}

export async function markLeadsContacted(
  user: LiveUser,
  input: { ids?: string[]; match?: { q?: string; filter?: string; archived?: "0" | "1"; listId?: string }; occurredAt: string; templateSrNo?: string },
  ip: string | null,
) {
  const occurredAt = parseOccurredAt(input.occurredAt);
  if (Number.isNaN(occurredAt.getTime())) {
    throw new LeadRuleError("invalid", "Enter a valid contact date.", 400);
  }
  const ids = input.match
    ? await listMatchingLeadIds(user, {
        archived: input.match.archived ?? "0",
        q: input.match.q,
        filter: input.match.filter,
        listId: input.match.listId,
      })
    : (input.ids ?? []);
  if (ids.length === 0) {
    throw new LeadRuleError("invalid", "Select at least one lead.", 400);
  }
  const leads = await getDb().lead.findMany({
    where: scopedWhere(user, { id: { in: ids }, archivedAt: null }),
    select: { id: true, status: true },
  });
  if (leads.length !== ids.length) {
    throw new LeadRuleError("not_found", "One or more leads are not available.", 404);
  }

  const templateSrNo = input.templateSrNo?.trim() || null;
  for (const lead of leads) {
    const nextStatus =
      lead.status === "NEW" || lead.status === "IN_LIST" || lead.status === "EXPORTED" ? "CONTACTED" : lead.status;
    await getDb().lead.update({
      where: { id: lead.id },
      data: {
        lastContactedAt: occurredAt,
        timesContacted: { increment: 1 },
        status: nextStatus,
        ...(templateSrNo ? { templateSrNo } : {}),
      },
    });
    await getDb().leadEvent.create({
      data: {
        leadId: lead.id,
        userId: user.id,
        type: "CONTACTED",
        note: "Marked as contacted.",
        templateSrNo,
        occurredAt,
      },
    });
  }

  await writeAudit({
    actorId: user.id,
    action: "LEAD_CONTACTED",
    entity: "Lead",
    after: { ids, templateSrNo, occurredAt: occurredAt.toISOString() },
    ip,
  });
  return { updated: leads.length };
}

export async function importLeadStatuses(
  user: LiveUser,
  input: { emails: string[]; status: "REPLIED" | "INTERESTED" | "NOT_INTERESTED" | "BOUNCED" | "UNSUBSCRIBED"; occurredAt?: string },
  ip: string | null,
) {
  const occurredAt = input.occurredAt ? parseOccurredAt(input.occurredAt) : new Date();
  if (Number.isNaN(occurredAt.getTime())) {
    throw new LeadRuleError("invalid", "Enter a valid date.", 400);
  }
  const emails = [...new Set(input.emails.map((email) => normalizeEmail(email)).filter(Boolean))];
  const leads = await getDb().lead.findMany({
    where: scopedWhere(user, { normalizedEmail: { in: emails }, archivedAt: null }),
    select: { id: true, email: true },
  });

  for (const lead of leads) {
    await updateLead(user, lead.id, { status: input.status }, ip);
    await getDb().leadEvent.create({
      data: {
        leadId: lead.id,
        userId: user.id,
        type: input.status,
        note: `Status imported as ${input.status.replaceAll("_", " ").toLowerCase()}.`,
        occurredAt,
      },
    });
  }

  await writeAudit({
    actorId: user.id,
    action: "STATUS_IMPORTED",
    entity: "Lead",
    after: { status: input.status, matched: leads.length, requested: emails.length },
    ip,
  });

  return { matched: leads.length, requested: emails.length };
}
