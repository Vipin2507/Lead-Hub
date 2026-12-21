import ExcelJS from "exceljs";
import Papa from "papaparse";
import { Prisma, type ExportFormat, type Lead, type LeadStatus } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/auth/audit";
import type { LiveUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { escapeExportCell, isValidExportEmail } from "@/lib/exports/formula";
import { leadImportFields, leadImportHeaders, type LeadImportField } from "@/lib/imports/fields";
import { listMatchingLeadIds } from "@/lib/leads/service";
import { can, scopeByRole } from "@/lib/permissions";
import type { ExportCreateInput, ExportPreviewInput } from "@/lib/schemas/export";
import { getCooldownDays } from "@/lib/settings/service";

export class ExportRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 400,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export type ExportPreview = {
  total: number;
  neverUsed: number;
  cooldown: number;
  suppressed: number;
  invalidEmail: number;
  eligible: number;
  cooldownDays: number;
};

export type PublicExport = {
  id: string;
  purpose: string;
  format: ExportFormat;
  rowCount: number;
  status: string;
  userId: string;
  userName: string;
  listId: string | null;
  overrideCooldown: boolean;
  overrideReason: string | null;
  createdAt: string;
  columns: string[];
};

type LockedLead = {
  id: string;
  email: string;
  normalizedEmail: string;
  companyDomain: string | null;
  lastExportedAt: Date | null;
  lastContactedAt: Date | null;
  timesExported: number;
  timesContacted: number;
  status: LeadStatus;
};

const largeExportThreshold = 250;

function exportScope(user: LiveUser): { userId?: string } {
  if (user.role === "ADMIN") {
    return {};
  }
  return { userId: user.id };
}

function orderedColumns(columns: string[]): LeadImportField[] {
  const selected = new Set(columns);
  return leadImportFields.filter((field) => selected.has(field));
}

function lastUsedAt(lead: LockedLead): Date | null {
  const exported = lead.lastExportedAt?.getTime() ?? 0;
  const contacted = lead.lastContactedAt?.getTime() ?? 0;
  const latest = Math.max(exported, contacted);
  return latest > 0 ? new Date(latest) : null;
}

function isSuppressed(
  lead: LockedLead,
  emails: Set<string>,
  domains: Set<string>,
): boolean {
  if (emails.has(lead.normalizedEmail)) {
    return true;
  }
  if (lead.companyDomain && domains.has(lead.companyDomain)) {
    return true;
  }
  const at = lead.email.lastIndexOf("@");
  if (at >= 0) {
    const domain = lead.email.slice(at + 1).toLowerCase();
    if (domains.has(domain)) {
      return true;
    }
  }
  return false;
}

async function loadSuppressionSets() {
  const rows = await getDb().suppression.findMany({ select: { value: true, type: true } });
  return {
    emails: new Set(rows.filter((row) => row.type === "EMAIL").map((row) => row.value.toLowerCase())),
    domains: new Set(rows.filter((row) => row.type === "DOMAIN").map((row) => row.value.toLowerCase())),
  };
}

function classify(
  leads: LockedLead[],
  suppression: { emails: Set<string>; domains: Set<string> },
  cooldownDays: number,
  overrideCooldown: boolean,
): { preview: ExportPreview; eligible: LockedLead[] } {
  const cutoff = Date.now() - cooldownDays * 24 * 60 * 60 * 1000;
  let neverUsed = 0;
  let cooldown = 0;
  let suppressed = 0;
  let invalidEmail = 0;
  const eligible: LockedLead[] = [];

  for (const lead of leads) {
    const invalid = !isValidExportEmail(lead.email);
    const blocked = isSuppressed(lead, suppression.emails, suppression.domains);
    const usedAt = lastUsedAt(lead);
    const inCooldown = usedAt !== null && usedAt.getTime() >= cutoff;
    const unused = lead.timesExported === 0 && lead.timesContacted === 0;

    if (unused) {
      neverUsed += 1;
    }
    if (invalid) {
      invalidEmail += 1;
      continue;
    }
    if (blocked) {
      suppressed += 1;
      continue;
    }
    if (inCooldown) {
      cooldown += 1;
      if (!overrideCooldown) {
        continue;
      }
    }
    eligible.push(lead);
  }

  return {
    preview: {
      total: leads.length,
      neverUsed,
      cooldown,
      suppressed,
      invalidEmail,
      eligible: eligible.length,
      cooldownDays,
    },
    eligible,
  };
}

async function resolveLeadIds(user: LiveUser, input: ExportPreviewInput): Promise<string[]> {
  if (input.ids && input.ids.length > 0) {
    const rows = await getDb().lead.findMany({
      where: { id: { in: input.ids }, archivedAt: null, ...scopeByRole(user) },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }
  return listMatchingLeadIds(user, {
    archived: input.match?.archived ?? "0",
    q: input.match?.q,
    filter: input.match?.filter,
    listId: input.listId ?? input.match?.listId,
  });
}

async function loadLeads(user: LiveUser, ids: string[]): Promise<LockedLead[]> {
  if (ids.length === 0) {
    return [];
  }
  return getDb().lead.findMany({
    where: { id: { in: ids }, archivedAt: null, ...scopeByRole(user) },
    select: {
      id: true,
      email: true,
      normalizedEmail: true,
      companyDomain: true,
      lastExportedAt: true,
      lastContactedAt: true,
      timesExported: true,
      timesContacted: true,
      status: true,
    },
  });
}

async function lockLeads(
  tx: Prisma.TransactionClient,
  user: LiveUser,
  ids: string[],
): Promise<LockedLead[]> {
  if (ids.length === 0) {
    return [];
  }
  const ownerSql = user.role === "ADMIN" ? Prisma.empty : Prisma.sql`AND "ownerId" = ${user.id}`;
  return tx.$queryRaw<LockedLead[]>`
    SELECT id, email, "normalizedEmail", "companyDomain", "lastExportedAt", "lastContactedAt",
           "timesExported", "timesContacted", status
    FROM "Lead"
    WHERE id IN (${Prisma.join(ids)})
      AND "archivedAt" IS NULL
      ${ownerSql}
    FOR UPDATE
  `;
}

function toPublicExport(row: {
  id: string;
  purpose: string;
  format: ExportFormat;
  rowCount: number;
  status: string;
  userId: string;
  user: { name: string };
  listId: string | null;
  overrideCooldown: boolean;
  overrideReason: string | null;
  createdAt: Date;
  columns: Prisma.JsonValue;
}): PublicExport {
  return {
    id: row.id,
    purpose: row.purpose,
    format: row.format,
    rowCount: row.rowCount,
    status: row.status,
    userId: row.userId,
    userName: row.user.name,
    listId: row.listId,
    overrideCooldown: row.overrideCooldown,
    overrideReason: row.overrideReason,
    createdAt: row.createdAt.toISOString(),
    columns: Array.isArray(row.columns) ? row.columns.map(String) : [],
  };
}

export async function previewExport(user: LiveUser, input: ExportPreviewInput): Promise<ExportPreview> {
  if (!can(user.role, "exports:read")) {
    throw new ExportRuleError("forbidden", "You cannot export leads.", 403);
  }
  const ids = await resolveLeadIds(user, input);
  const [leads, suppression, cooldownDays] = await Promise.all([
    loadLeads(user, ids),
    loadSuppressionSets(),
    getCooldownDays(),
  ]);
  return classify(leads, suppression, cooldownDays, Boolean(input.overrideCooldown)).preview;
}

export async function listExports(user: LiveUser) {
  const rows = await getDb().export.findMany({
    where: exportScope(user),
    omit: { fileBytes: true },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(toPublicExport);
}

export async function getExport(user: LiveUser, id: string) {
  const row = await getDb().export.findFirst({
    where: { id, ...exportScope(user) },
    omit: { fileBytes: true },
    include: {
      user: { select: { name: true } },
      items: {
        include: { lead: { select: { id: true, companyName: true, email: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!row) {
    return null;
  }
  return {
    ...toPublicExport(row),
    leads: row.items.map((item) => ({
      id: item.lead.id,
      companyName: item.lead.companyName,
      email: item.lead.email,
    })),
  };
}

function cellValue(lead: Lead, field: LeadImportField): string {
  const value = lead[field];
  return escapeExportCell(value == null ? "" : String(value));
}

async function writeExportFile(exportId: string): Promise<Buffer> {
  const record = await getDb().export.findUnique({
    where: { id: exportId },
    include: {
      items: {
        include: { lead: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!record) {
    throw new ExportRuleError("not_found", "That export does not exist.", 404);
  }
  const columns = orderedColumns(Array.isArray(record.columns) ? record.columns.map(String) : [...leadImportFields]);
  const headers = columns.map((field) => leadImportHeaders[field]);
  const rows = record.items.map((item) => columns.map((field) => cellValue(item.lead, field)));
  let buffer: Buffer;
  if (record.format === "CSV") {
    buffer = Buffer.from(Papa.unparse({ fields: headers, data: rows }), "utf8");
  } else {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Leads", { views: [{ state: "frozen", ySplit: 1 }] });
    sheet.addRow(headers);
    const header = sheet.getRow(1);
    header.font = { bold: true, color: { argb: "FFC7FE01" } };
    header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF141414" } };
    for (const row of rows) {
      sheet.addRow(row);
    }
    buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  }

  await getDb().export.update({
    where: { id: exportId },
    data: { fileBytes: new Uint8Array(buffer), storedPath: null, status: "COMPLETED", errorMessage: null },
  });
  return buffer;
}

export async function processExport(exportId: string) {
  try {
    await writeExportFile(exportId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The export failed.";
    await getDb().export.update({
      where: { id: exportId },
      data: { status: "FAILED", errorMessage: message },
    });
    throw error;
  }
}

export async function createExport(user: LiveUser, input: ExportCreateInput, ip: string | null) {
  if (!can(user.role, "exports:read")) {
    throw new ExportRuleError("forbidden", "You cannot export leads.", 403);
  }
  const overrideCooldown = Boolean(input.overrideCooldown);
  if (overrideCooldown && user.role !== "ADMIN") {
    throw new ExportRuleError("forbidden", "Only an admin can override the cooldown.", 403);
  }
  if (overrideCooldown && !input.overrideReason?.trim()) {
    throw new ExportRuleError("invalid", "Give a reason for the cooldown override.", 400, {
      overrideReason: "A reason is required.",
    });
  }

  const columns = orderedColumns(input.columns);
  if (columns.length === 0) {
    throw new ExportRuleError("invalid", "Choose at least one column.", 400);
  }

  const ids = await resolveLeadIds(user, input);
  const cooldownDays = await getCooldownDays();
  const suppression = await loadSuppressionSets();
  const now = new Date();

  const created = await getDb().$transaction(
    async (tx) => {
      const locked = await lockLeads(tx, user, ids);
      const { preview, eligible } = classify(locked, suppression, cooldownDays, overrideCooldown);
      if (eligible.length === 0) {
        throw new ExportRuleError("invalid", "No eligible leads to export.", 400);
      }

      const record = await tx.export.create({
        data: {
          userId: user.id,
          listId: input.listId ?? input.match?.listId ?? null,
          format: input.format,
          columns,
          filterJson: input.match?.filter ? JSON.parse(input.match.filter) : undefined,
          rowCount: eligible.length,
          purpose: input.purpose.trim(),
          status: eligible.length > largeExportThreshold ? "RUNNING" : "PENDING",
          overrideCooldown,
          overrideReason: overrideCooldown ? input.overrideReason?.trim() : null,
        },
      });

      await tx.exportItem.createMany({
        data: eligible.map((lead) => ({ exportId: record.id, leadId: lead.id })),
      });

      const eligibleIds = eligible.map((lead) => lead.id);
      await tx.lead.updateMany({
        where: { id: { in: eligibleIds } },
        data: { lastExportedAt: now, timesExported: { increment: 1 } },
      });
      await tx.lead.updateMany({
        where: { id: { in: eligibleIds }, status: { in: ["NEW", "IN_LIST"] } },
        data: { status: "EXPORTED" },
      });
      await tx.leadEvent.createMany({
        data: eligible.map((lead) => ({
          leadId: lead.id,
          userId: user.id,
          type: "EXPORTED",
          note: `Exported for ${input.purpose.trim()}.`,
          occurredAt: now,
        })),
      });

      return { record, preview };
    },
    { timeout: 120_000, maxWait: 20_000 },
  );

  await writeAudit({
    actorId: user.id,
    action: "EXPORT_CREATED",
    entity: "Export",
    entityId: created.record.id,
    after: { purpose: created.record.purpose, rowCount: created.record.rowCount },
    ip,
  });

  if (created.record.rowCount > largeExportThreshold) {
    const { enqueueExport } = await import("@/lib/jobs");
    await enqueueExport(created.record.id);
  } else {
    await processExport(created.record.id);
  }

  const fresh = await getDb().export.findUniqueOrThrow({
    where: { id: created.record.id },
    omit: { fileBytes: true },
    include: { user: { select: { name: true } } },
  });
  return { export: toPublicExport(fresh), preview: created.preview };
}

export async function readExportFile(user: LiveUser, id: string) {
  const record = await getDb().export.findFirst({
    where: { id, ...exportScope(user) },
  });
  if (!record) {
    throw new ExportRuleError("not_found", "That export does not exist.", 404);
  }
  if (record.status === "RUNNING" || record.status === "PENDING") {
    throw new ExportRuleError("invalid", "This export is still running.", 409);
  }
  if (record.status === "FAILED") {
    throw new ExportRuleError("invalid", record.errorMessage ?? "This export failed.", 400);
  }
  const buffer = record.fileBytes ? Buffer.from(record.fileBytes) : await writeExportFile(record.id);
  const safePurpose = record.purpose.replace(/[^\w.-]+/g, "-").slice(0, 40) || "export";
  return {
    buffer,
    fileName: `leadhub-${safePurpose}.${record.format === "CSV" ? "csv" : "xlsx"}`,
    contentType:
      record.format === "CSV"
        ? "text/csv; charset=utf-8"
        : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  };
}
