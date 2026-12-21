import type { LeadStatus, List, ListType, Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/auth/audit";
import type { LiveUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listMatchingLeadIds } from "@/lib/leads/service";
import { can, scopeByRole } from "@/lib/permissions";
import { emptyFilterDocument, parseFilterDocument, type FilterDocument } from "@/lib/schemas/filter";
import type {
  ListCombineInput,
  ListMembersInput,
  ListPatchInput,
  ListSplitInput,
  ListWriteInput,
} from "@/lib/schemas/list";
import { leadStatuses } from "@/lib/schemas/lead";

export class ListRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 400,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export type PublicList = {
  id: string;
  name: string;
  description: string | null;
  type: ListType;
  color: string;
  ownerId: string;
  ownerName: string;
  filterJson: FilterDocument | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  memberCount: number;
  unusedCount: number;
  statusCounts: Record<LeadStatus, number>;
};

type ListWithOwner = List & { owner: { name: string } };

function emptyStatusCounts(): Record<LeadStatus, number> {
  return {
    NEW: 0,
    IN_LIST: 0,
    EXPORTED: 0,
    CONTACTED: 0,
    REPLIED: 0,
    INTERESTED: 0,
    NOT_INTERESTED: 0,
    BOUNCED: 0,
    UNSUBSCRIBED: 0,
  };
}

function storedFilter(value: Prisma.JsonValue | null): FilterDocument | null {
  if (!value) {
    return null;
  }
  return parseFilterDocument(JSON.stringify(value));
}

async function findScopedList(user: LiveUser, id: string, includeArchived = false) {
  return getDb().list.findFirst({
    where: {
      id,
      ...scopeByRole(user),
      ...(includeArchived ? {} : { archivedAt: null }),
    },
    include: { owner: { select: { name: true } } },
  });
}

async function memberIdsForList(user: LiveUser, list: List): Promise<string[]> {
  if (list.type === "SMART") {
    return listMatchingLeadIds(user, {
      archived: "0",
      filter: JSON.stringify(storedFilter(list.filterJson) ?? emptyFilterDocument),
    });
  }
  const rows = await getDb().listMember.findMany({
    where: { listId: list.id, lead: { archivedAt: null, ...scopeByRole(user) } },
    select: { leadId: true },
  });
  return rows.map((row) => row.leadId);
}

async function countsForIds(ids: string[]): Promise<{
  memberCount: number;
  unusedCount: number;
  statusCounts: Record<LeadStatus, number>;
}> {
  const statusCounts = emptyStatusCounts();
  if (ids.length === 0) {
    return { memberCount: 0, unusedCount: 0, statusCounts };
  }
  const [grouped, unusedCount] = await Promise.all([
    getDb().lead.groupBy({
      by: ["status"],
      where: { id: { in: ids } },
      _count: { _all: true },
    }),
    getDb().lead.count({
      where: { id: { in: ids }, timesExported: 0, timesContacted: 0 },
    }),
  ]);
  for (const row of grouped) {
    statusCounts[row.status] = row._count._all;
  }
  return { memberCount: ids.length, unusedCount, statusCounts };
}

async function toPublicList(user: LiveUser, list: ListWithOwner): Promise<PublicList> {
  const ids = await memberIdsForList(user, list);
  const counts = await countsForIds(ids);
  return {
    id: list.id,
    name: list.name,
    description: list.description,
    type: list.type,
    color: list.color,
    ownerId: list.ownerId,
    ownerName: list.owner.name,
    filterJson: storedFilter(list.filterJson),
    archivedAt: list.archivedAt?.toISOString() ?? null,
    createdAt: list.createdAt.toISOString(),
    updatedAt: list.updatedAt.toISOString(),
    ...counts,
  };
}

async function assertOwnedLeads(user: LiveUser, leadIds: string[]) {
  const unique = [...new Set(leadIds)];
  const leads = await getDb().lead.findMany({
    where: { id: { in: unique }, archivedAt: null, ...scopeByRole(user) },
    select: { id: true, status: true },
  });
  if (leads.length !== unique.length) {
    throw new ListRuleError("not_found", "One or more leads are not available.", 404);
  }
  return leads;
}

async function addMembers(user: LiveUser, listId: string, leadIds: string[]) {
  const leads = await assertOwnedLeads(user, leadIds);
  if (leads.length === 0) {
    return 0;
  }
  await getDb().listMember.createMany({
    data: leads.map((lead) => ({
      listId,
      leadId: lead.id,
      addedById: user.id,
    })),
    skipDuplicates: true,
  });
  const fresh = leads.filter((lead) => lead.status === "NEW").map((lead) => lead.id);
  if (fresh.length > 0) {
    await getDb().lead.updateMany({
      where: { id: { in: fresh } },
      data: { status: "IN_LIST" },
    });
  }
  return leads.length;
}

export async function listLists(user: LiveUser) {
  const rows = await getDb().list.findMany({
    where: { archivedAt: null, ...scopeByRole(user) },
    include: { owner: { select: { name: true } } },
    orderBy: { updatedAt: "desc" },
  });
  return Promise.all(rows.map((row) => toPublicList(user, row)));
}

export async function getList(user: LiveUser, id: string) {
  const list = await findScopedList(user, id, user.role === "ADMIN");
  if (!list) {
    return null;
  }
  return toPublicList(user, list);
}

export async function createList(user: LiveUser, input: ListWriteInput, ip: string | null) {
  if (!can(user.role, "lists:create")) {
    throw new ListRuleError("forbidden", "You cannot create a list.", 403);
  }

  const type = input.type ?? "STATIC";
  if (type === "SMART" && !input.filterJson) {
    throw new ListRuleError("invalid", "A smart list needs a filter.", 400, {
      filterJson: "Add a filter for this smart list.",
    });
  }

  let leadIds = input.leadIds ?? [];
  if (type === "STATIC" && input.fromFilter) {
    leadIds = await listMatchingLeadIds(user, {
      archived: input.query?.archived ?? "0",
      q: input.query?.q,
      filter: JSON.stringify(input.query?.filter ?? emptyFilterDocument),
      listId: input.query?.listId,
    });
  }

  const list = await getDb().list.create({
    data: {
      ownerId: user.id,
      name: input.name,
      description: input.description?.trim() ? input.description.trim() : null,
      type,
      color: input.color?.trim() || "primary",
      filterJson: type === "SMART" ? (input.filterJson ?? emptyFilterDocument) : undefined,
    },
    include: { owner: { select: { name: true } } },
  });

  if (type === "STATIC" && leadIds.length > 0) {
    await addMembers(user, list.id, leadIds);
  }

  await writeAudit({
    actorId: user.id,
    action: "LIST_CREATED",
    entity: "List",
    entityId: list.id,
    after: { name: list.name, type: list.type, members: leadIds.length },
    ip,
  });

  return toPublicList(user, list);
}

export async function updateList(user: LiveUser, id: string, input: ListPatchInput, ip: string | null) {
  const current = await findScopedList(user, id, true);
  if (!current) {
    throw new ListRuleError("not_found", "That list does not exist.", 404);
  }
  if (input.filterJson && current.type !== "SMART") {
    throw new ListRuleError("invalid", "Only a smart list keeps a filter.", 400);
  }

  const list = await getDb().list.update({
    where: { id },
    data: {
      name: input.name,
      description: input.description === undefined ? undefined : input.description,
      color: input.color,
      filterJson: input.filterJson,
      archivedAt:
        input.archived === undefined ? undefined : input.archived ? new Date() : null,
    },
    include: { owner: { select: { name: true } } },
  });

  await writeAudit({
    actorId: user.id,
    action: "LIST_UPDATED",
    entity: "List",
    entityId: list.id,
    after: { name: list.name },
    ip,
  });

  return toPublicList(user, list);
}

export async function archiveList(user: LiveUser, id: string, ip: string | null) {
  const current = await findScopedList(user, id);
  if (!current) {
    throw new ListRuleError("not_found", "That list does not exist.", 404);
  }
  const list = await getDb().list.update({
    where: { id },
    data: { archivedAt: new Date() },
    include: { owner: { select: { name: true } } },
  });
  await writeAudit({
    actorId: user.id,
    action: "LIST_ARCHIVED",
    entity: "List",
    entityId: list.id,
    ip,
  });
  return toPublicList(user, list);
}

export async function addListMembers(user: LiveUser, id: string, input: ListMembersInput, ip: string | null) {
  const list = await findScopedList(user, id);
  if (!list) {
    throw new ListRuleError("not_found", "That list does not exist.", 404);
  }
  if (list.type === "SMART") {
    throw new ListRuleError("invalid", "A smart list stays in sync with its filter.", 400);
  }
  const added = await addMembers(user, list.id, input.leadIds);
  await writeAudit({
    actorId: user.id,
    action: "LIST_MEMBERS_ADDED",
    entity: "List",
    entityId: list.id,
    after: { added },
    ip,
  });
  return toPublicList(user, list);
}

export async function removeListMembers(user: LiveUser, id: string, input: ListMembersInput, ip: string | null) {
  const list = await findScopedList(user, id);
  if (!list) {
    throw new ListRuleError("not_found", "That list does not exist.", 404);
  }
  if (list.type === "SMART") {
    throw new ListRuleError("invalid", "A smart list stays in sync with its filter.", 400);
  }
  await assertOwnedLeads(user, input.leadIds);
  await getDb().listMember.deleteMany({
    where: { listId: list.id, leadId: { in: input.leadIds } },
  });
  await writeAudit({
    actorId: user.id,
    action: "LIST_MEMBERS_REMOVED",
    entity: "List",
    entityId: list.id,
    after: { removed: input.leadIds.length },
    ip,
  });
  return toPublicList(user, list);
}

function shuffle<T>(items: T[]): T[] {
  const next = [...items];
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    const current = next[index];
    const other = next[swap];
    if (current === undefined || other === undefined) {
      continue;
    }
    next[index] = other;
    next[swap] = current;
  }
  return next;
}

export async function splitList(user: LiveUser, id: string, input: ListSplitInput, ip: string | null) {
  const list = await findScopedList(user, id);
  if (!list) {
    throw new ListRuleError("not_found", "That list does not exist.", 404);
  }
  const ids = shuffle(await memberIdsForList(user, list));
  if (ids.length === 0) {
    throw new ListRuleError("invalid", "This list has no leads to split.", 400);
  }
  const prefix = input.namePrefix?.trim() || list.name;
  const created: PublicList[] = [];
  for (let part = 0; part < input.parts; part += 1) {
    const slice = ids.filter((_, index) => index % input.parts === part);
    const child = await createList(
      user,
      {
        name: `${prefix} ${part + 1}`,
        type: "STATIC",
        leadIds: slice,
      },
      ip,
    );
    created.push(child);
  }
  await writeAudit({
    actorId: user.id,
    action: "LIST_SPLIT",
    entity: "List",
    entityId: list.id,
    after: { parts: input.parts, created: created.map((item) => item.id) },
    ip,
  });
  return created;
}

export async function combineLists(user: LiveUser, input: ListCombineInput, ip: string | null) {
  const left = await findScopedList(user, input.leftId);
  const right = await findScopedList(user, input.rightId);
  if (!left || !right) {
    throw new ListRuleError("not_found", "One or both lists are not available.", 404);
  }
  const leftIds = new Set(await memberIdsForList(user, left));
  const rightIds = new Set(await memberIdsForList(user, right));
  let result: string[] = [];
  if (input.operation === "union") {
    result = [...new Set([...leftIds, ...rightIds])];
  } else if (input.operation === "intersect") {
    result = [...leftIds].filter((id) => rightIds.has(id));
  } else {
    result = [...leftIds].filter((id) => !rightIds.has(id));
  }
  const created = await createList(
    user,
    { name: input.name, type: "STATIC", leadIds: result },
    ip,
  );
  await writeAudit({
    actorId: user.id,
    action: "LIST_COMBINED",
    entity: "List",
    entityId: created.id,
    after: { operation: input.operation, leftId: left.id, rightId: right.id, members: result.length },
    ip,
  });
  return created;
}

export { leadStatuses };
