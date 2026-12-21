import { writeAudit } from "@/lib/auth/audit";
import type { LiveUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { can } from "@/lib/permissions";

export class TemplateError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export type PublicTemplate = {
  id: string;
  srNo: string;
  name: string;
  subject: string;
  body: string;
  isActive: boolean;
};

function toPublic(row: {
  id: string;
  srNo: string;
  name: string;
  subject: string;
  body: string;
  isActive: boolean;
}): PublicTemplate {
  return {
    id: row.id,
    srNo: row.srNo,
    name: row.name,
    subject: row.subject,
    body: row.body,
    isActive: row.isActive,
  };
}

export async function listTemplates(activeOnly = false) {
  const rows = await getDb().template.findMany({
    where: activeOnly ? { isActive: true } : undefined,
    orderBy: { srNo: "asc" },
  });
  return rows.map(toPublic);
}

export async function createTemplate(
  user: LiveUser,
  input: { srNo: string; name: string; subject: string; body: string; isActive?: boolean },
  ip: string | null,
) {
  if (!can(user.role, "templates:manage")) {
    throw new TemplateError("forbidden", "Only an admin can manage templates.", 403);
  }
  const existing = await getDb().template.findUnique({ where: { srNo: input.srNo.trim() } });
  if (existing) {
    throw new TemplateError("conflict", "That template number already exists.", 409);
  }
  const row = await getDb().template.create({
    data: {
      srNo: input.srNo.trim(),
      name: input.name.trim(),
      subject: input.subject.trim(),
      body: input.body,
      isActive: input.isActive ?? true,
    },
  });
  await writeAudit({
    actorId: user.id,
    action: "TEMPLATE_CREATED",
    entity: "Template",
    entityId: row.id,
    after: { srNo: row.srNo, name: row.name },
    ip,
  });
  return toPublic(row);
}

export async function updateTemplate(
  user: LiveUser,
  id: string,
  input: { srNo?: string; name?: string; subject?: string; body?: string; isActive?: boolean },
  ip: string | null,
) {
  if (!can(user.role, "templates:manage")) {
    throw new TemplateError("forbidden", "Only an admin can manage templates.", 403);
  }
  const current = await getDb().template.findUnique({ where: { id } });
  if (!current) {
    throw new TemplateError("not_found", "That template does not exist.", 404);
  }
  const row = await getDb().template.update({
    where: { id },
    data: {
      srNo: input.srNo?.trim(),
      name: input.name?.trim(),
      subject: input.subject?.trim(),
      body: input.body,
      isActive: input.isActive,
    },
  });
  await writeAudit({
    actorId: user.id,
    action: "TEMPLATE_UPDATED",
    entity: "Template",
    entityId: row.id,
    after: { srNo: row.srNo, isActive: row.isActive },
    ip,
  });
  return toPublic(row);
}

export async function deleteTemplate(user: LiveUser, id: string, ip: string | null) {
  if (!can(user.role, "templates:manage")) {
    throw new TemplateError("forbidden", "Only an admin can manage templates.", 403);
  }
  const current = await getDb().template.findUnique({ where: { id } });
  if (!current) {
    throw new TemplateError("not_found", "That template does not exist.", 404);
  }
  await getDb().template.delete({ where: { id } });
  await writeAudit({
    actorId: user.id,
    action: "TEMPLATE_DELETED",
    entity: "Template",
    entityId: id,
    before: { srNo: current.srNo },
    ip,
  });
  return { id };
}
