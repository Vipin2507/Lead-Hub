import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/auth/audit";
import type { LiveUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { autoMapHeaders, type ColumnMapping } from "@/lib/imports/fields";
import { mapRow, mappingHasRequiredFields, type MappedImportRow } from "@/lib/imports/map";
import {
  dataRowsFromSheet,
  hashBuffer,
  headersFromSheet,
  ImportFileError,
  isEmptyRow,
  MAX_IMPORT_ROWS,
  parseImportFile,
} from "@/lib/imports/parse";
import { validateMappedRow } from "@/lib/imports/validate";
import { enqueueImport } from "@/lib/jobs";
import { normalizeEmail, normalizeUrl } from "@/lib/leads/normalize";
import type { ImportMappingInput, ImportRowPatchInput } from "@/lib/schemas/import";

export class ImportRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 400,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

function scopeBatch(user: LiveUser): Prisma.ImportBatchWhereInput {
  return user.role === "ADMIN" ? {} : { userId: user.id };
}

function asMapping(value: Prisma.JsonValue | null): ColumnMapping {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  const mapping: ColumnMapping = {};
  for (const [key, target] of Object.entries(value)) {
    if (typeof target === "string") {
      mapping[key] = target as ColumnMapping[string];
    }
  }
  return mapping;
}

function asMapped(value: Prisma.JsonValue | null): MappedImportRow | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as MappedImportRow;
}

function otherOwnerMessage(ownerName: string, lastContactedAt: Date | null): string {
  const contacted = lastContactedAt ? lastContactedAt.toISOString().slice(0, 10) : "never";
  return `Already exists, owned by ${ownerName}, last contacted ${contacted}`;
}

async function loadWorkbook(batch: { fileBytes: Uint8Array | null; fileName: string }) {
  if (!batch.fileBytes) {
    throw new ImportRuleError("missing_file", "The uploaded file is no longer available.", 410);
  }
  return parseImportFile(batch.fileName, Buffer.from(batch.fileBytes));
}

async function findBatch(user: LiveUser, id: string) {
  return getDb().importBatch.findFirst({
    where: { id, ...scopeBatch(user) },
    include: { user: { select: { name: true } } },
  });
}

export async function listImportBatches(user: LiveUser) {
  const batches = await getDb().importBatch.findMany({
    where: scopeBatch(user),
    omit: { fileBytes: true },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return batches.map(toPublicBatch);
}

function toPublicBatch(batch: {
  id: string;
  fileName: string;
  fileHash: string;
  sheetName: string | null;
  headerRow: number;
  columnMapping: Prisma.JsonValue | null;
  defaultDuplicateAction: string;
  status: string;
  totalRows: number;
  processedRows: number;
  inserted: number;
  updated: number;
  skipped: number;
  failed: number;
  errorMessage: string | null;
  createdAt: Date;
  user: { name: string };
}) {
  return {
    id: batch.id,
    fileName: batch.fileName,
    fileHash: batch.fileHash,
    sheetName: batch.sheetName,
    headerRow: batch.headerRow,
    columnMapping: asMapping(batch.columnMapping),
    defaultDuplicateAction: batch.defaultDuplicateAction,
    status: batch.status,
    totalRows: batch.totalRows,
    processedRows: batch.processedRows,
    inserted: batch.inserted,
    updated: batch.updated,
    skipped: batch.skipped,
    failed: batch.failed,
    errorMessage: batch.errorMessage,
    createdAt: batch.createdAt.toISOString(),
    uploadedBy: batch.user.name,
  };
}

export async function createImportBatch(
  user: LiveUser,
  fileName: string,
  buffer: Buffer,
  ip: string | null,
) {
  const workbook = await parseImportFile(fileName, buffer);
  const fileHash = hashBuffer(buffer);
  const previous = await getDb().importBatch.findFirst({
    where: { fileHash, ...scopeBatch(user), status: { in: ["COMPLETED", "UNDONE"] } },
    omit: { fileBytes: true },
    orderBy: { createdAt: "desc" },
  });

  const saved = await getDb().importBatch.create({
    data: {
      userId: user.id,
      fileName,
      fileHash,
      sheetName: workbook.sheets[0]?.name ?? null,
      status: "UPLOADED",
      fileBytes: new Uint8Array(buffer),
    },
    include: { user: { select: { name: true } } },
  });

  await writeAudit({
    actorId: user.id,
    action: "IMPORT_UPLOADED",
    entity: "ImportBatch",
    entityId: saved.id,
    after: { fileName, fileHash },
    ip,
  });

  return {
    batch: toPublicBatch(saved),
    sheets: workbook.sheets.map((sheet) => sheet.name),
    previousUpload: previous
      ? { id: previous.id, createdAt: previous.createdAt.toISOString(), status: previous.status }
      : null,
  };
}

async function previewFor(batch: {
  fileBytes: Uint8Array | null;
  fileName: string;
  sheetName: string | null;
  headerRow: number;
}) {
  const workbook = await loadWorkbook(batch);
  const sheet = workbook.sheets.find((item) => item.name === batch.sheetName) ?? workbook.sheets[0];
  if (!sheet) {
    throw new ImportRuleError("invalid", "Choose a sheet from the file.");
  }
  const headers = headersFromSheet(sheet, batch.headerRow);
  const preview = dataRowsFromSheet(sheet, batch.headerRow)
    .slice(0, 20)
    .map((row) => row.cells);
  return { sheets: workbook.sheets.map((item) => item.name), headers, preview, sheet };
}

export async function getImportBatch(
  user: LiveUser,
  id: string,
  query: { page: number; pageSize: number; outcome?: string },
) {
  const batch = await findBatch(user, id);
  if (!batch) {
    return null;
  }

  const preview =
    batch.fileBytes && ["UPLOADED", "MAPPED"].includes(batch.status)
      ? await previewFor(batch).catch(() => null)
      : null;
  const where: Prisma.ImportRowWhereInput = {
    batchId: batch.id,
    ...(query.outcome ? { outcome: query.outcome } : {}),
  };
  const [total, rows, counts] = await Promise.all([
    getDb().importRow.count({ where }),
    getDb().importRow.findMany({
      where,
      orderBy: { rowNumber: "asc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    getDb().importRow.groupBy({
      by: ["outcome"],
      where: { batchId: batch.id },
      _count: { _all: true },
    }),
  ]);

  return {
    batch: toPublicBatch(batch),
    sheets: preview?.sheets ?? (batch.sheetName ? [batch.sheetName] : []),
    headers: preview?.headers ?? Object.keys(asMapping(batch.columnMapping)),
    preview: preview?.preview ?? [],
    counts: Object.fromEntries(counts.map((item) => [item.outcome ?? "PENDING", item._count._all])),
    rows: rows.map((row) => ({
      id: row.id,
      rowNumber: row.rowNumber,
      rawData: row.rawData,
      mappedData: row.mappedData,
      outcome: row.outcome,
      errors: row.errors,
      warnings: row.warnings,
      matchedLeadId: row.matchedLeadId,
      duplicateAction: row.duplicateAction,
    })),
    meta: {
      total,
      page: query.page,
      pageSize: query.pageSize,
      pageCount: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

async function matchLead(user: LiveUser, mapped: MappedImportRow) {
  const email = mapped.email ? normalizeEmail(mapped.email) : "";
  const linkedin = mapped.pocLinkedin ? normalizeUrl(mapped.pocLinkedin) : null;
  if (!email && !linkedin) {
    return null;
  }
  return getDb().lead.findFirst({
    where: {
      archivedAt: null,
      OR: [...(email ? [{ normalizedEmail: email }] : []), ...(linkedin ? [{ pocLinkedin: linkedin }] : [])],
    },
    include: { owner: { select: { name: true } } },
  });
}

async function validateBatch(user: LiveUser, batchId: string) {
  const batch = await findBatch(user, batchId);
  if (!batch) {
    throw new ImportRuleError("not_found", "That import does not exist.", 404);
  }
  const mapping = asMapping(batch.columnMapping);
  if (!mappingHasRequiredFields(mapping)) {
    throw new ImportRuleError("invalid", "Map Company Name and Email ID before validating.", 400, {
      mapping: "Map Company Name and Email ID.",
    });
  }

  const { sheet, headers } = await previewFor(batch);
  const dataRows = dataRowsFromSheet(sheet, batch.headerRow);
  if (dataRows.length > MAX_IMPORT_ROWS) {
    throw new ImportRuleError("too_many", "Files can contain at most 50,000 rows.");
  }

  await getDb().importRow.deleteMany({ where: { batchId } });

  const prepared = dataRows.map((row) => {
    const rawData = Object.fromEntries(headers.map((header, index) => [header, row.cells[index] ?? ""]));
    if (isEmptyRow(row.cells)) {
      return { row, rawData, empty: true as const, validated: null };
    }
    return { row, rawData, empty: false as const, validated: validateMappedRow(mapRow(headers, row.cells, mapping)) };
  });

  const emails = prepared.flatMap((item) => (item.validated && item.validated.errors.length === 0 ? [item.validated.mapped.email] : []));
  const linkedins = prepared.flatMap((item) =>
    item.validated && item.validated.errors.length === 0 && item.validated.mapped.pocLinkedin
      ? [normalizeUrl(item.validated.mapped.pocLinkedin)].filter((value): value is string => Boolean(value))
      : [],
  );
  const existing =
    emails.length === 0 && linkedins.length === 0
      ? []
      : await getDb().lead.findMany({
          where: {
            archivedAt: null,
            OR: [
              ...(emails.length > 0 ? [{ normalizedEmail: { in: emails } }] : []),
              ...(linkedins.length > 0 ? [{ pocLinkedin: { in: linkedins } }] : []),
            ],
          },
          include: { owner: { select: { name: true } } },
        });
  const byEmail = new Map(existing.map((lead) => [lead.normalizedEmail, lead]));
  const byLinkedin = new Map(existing.filter((lead) => lead.pocLinkedin).map((lead) => [lead.pocLinkedin as string, lead]));

  const seenEmails = new Set<string>();
  const seenLinkedin = new Set<string>();
  const records: Prisma.ImportRowCreateManyInput[] = [];

  for (const item of prepared) {
    if (item.empty || !item.validated) {
      records.push({
        batchId,
        rowNumber: item.row.rowNumber,
        rawData: item.rawData,
        outcome: "SKIPPED",
        errors: [],
        warnings: [{ field: "row", message: "Empty row." }],
      });
      continue;
    }

    const validated = item.validated;
    let outcome = validated.errors.length > 0 ? "ERROR" : validated.warnings.length > 0 ? "WARNING" : "VALID";
    let matchedLeadId: string | null = null;
    const errors = [...validated.errors];

    if (errors.length === 0) {
      const email = validated.mapped.email;
      const linkedin = validated.mapped.pocLinkedin ? normalizeUrl(validated.mapped.pocLinkedin) : null;
      if ((email && seenEmails.has(email)) || (linkedin && seenLinkedin.has(linkedin))) {
        outcome = "DUPLICATE";
        errors.push({ field: "email", message: "This email or LinkedIn appears earlier in the file." });
      } else {
        const match = (email ? byEmail.get(email) : undefined) ?? (linkedin ? byLinkedin.get(linkedin) : undefined) ?? null;
        if (match) {
          matchedLeadId = match.id;
          outcome = "DUPLICATE";
          if (match.ownerId !== user.id && user.role !== "ADMIN") {
            errors.push({
              field: "email",
              message: otherOwnerMessage(match.owner.name, match.lastContactedAt),
            });
          }
        }
      }
      if (email) {
        seenEmails.add(email);
      }
      if (linkedin) {
        seenLinkedin.add(linkedin);
      }
    }

    records.push({
      batchId,
      rowNumber: item.row.rowNumber,
      rawData: item.rawData,
      mappedData: validated.mapped,
      outcome,
      errors,
      warnings: validated.warnings,
      matchedLeadId,
      duplicateAction: outcome === "DUPLICATE" ? batch.defaultDuplicateAction : null,
    });
  }

  for (let index = 0; index < records.length; index += 500) {
    await getDb().importRow.createMany({ data: records.slice(index, index + 500) });
  }

  const totalRows = records.length;
  await getDb().importBatch.update({
    where: { id: batchId },
    data: { status: "VALIDATED", totalRows, processedRows: 0 },
  });
}

export async function updateImportMapping(user: LiveUser, id: string, input: ImportMappingInput) {
  const batch = await findBatch(user, id);
  if (!batch) {
    throw new ImportRuleError("not_found", "That import does not exist.", 404);
  }
  if (["QUEUED", "RUNNING", "COMPLETED"].includes(batch.status)) {
    throw new ImportRuleError("locked", "This import can no longer be remapped.", 409);
  }

  const sheetName = input.sheetName ?? batch.sheetName;
  const headerRow = input.headerRow ?? batch.headerRow;
  const previewBatch = { ...batch, sheetName, headerRow };
  const preview = await previewFor(previewBatch);
  const mapping = input.mapping ?? (Object.keys(asMapping(batch.columnMapping)).length > 0 ? asMapping(batch.columnMapping) : autoMapHeaders(preview.headers));
  const defaultDuplicateAction = input.defaultDuplicateAction ?? batch.defaultDuplicateAction;

  await getDb().importBatch.update({
    where: { id },
    data: {
      sheetName,
      headerRow,
      columnMapping: mapping,
      defaultDuplicateAction,
      status: input.mapping ? "MAPPED" : "UPLOADED",
    },
  });

  if (input.mapping) {
    await validateBatch(user, id);
  }

  return getImportBatch(user, id, { page: 1, pageSize: 50 });
}

export async function patchImportRow(user: LiveUser, id: string, input: ImportRowPatchInput) {
  const batch = await findBatch(user, id);
  if (!batch) {
    throw new ImportRuleError("not_found", "That import does not exist.", 404);
  }
  if (batch.status !== "VALIDATED") {
    throw new ImportRuleError("locked", "Rows can be edited after validation and before commit.", 409);
  }

  const row = await getDb().importRow.findFirst({ where: { batchId: id, rowNumber: input.rowNumber } });
  if (!row) {
    throw new ImportRuleError("not_found", "That row does not exist.", 404);
  }

  const raw = row.rawData && typeof row.rawData === "object" && !Array.isArray(row.rawData) ? { ...(row.rawData as Record<string, string>) } : {};
  if (input.values) {
    for (const [key, value] of Object.entries(input.values)) {
      raw[key] = value;
    }
  }

  const mapping = asMapping(batch.columnMapping);
  const headers = Object.keys(raw);
  const cells = headers.map((header) => raw[header] ?? "");
  const validated = validateMappedRow(mapRow(headers, cells, mapping));
  let outcome = validated.errors.length > 0 ? "ERROR" : validated.warnings.length > 0 ? "WARNING" : "VALID";
  let matchedLeadId: string | null = null;
  const errors = [...validated.errors];

  if (errors.length === 0) {
    const match = await matchLead(user, validated.mapped);
    if (match) {
      matchedLeadId = match.id;
      outcome = "DUPLICATE";
      if (match.ownerId !== user.id && user.role !== "ADMIN") {
        errors.push({ field: "email", message: otherOwnerMessage(match.owner.name, match.lastContactedAt) });
      }
    }
  }

  await getDb().importRow.update({
    where: { id: row.id },
    data: {
      rawData: raw,
      mappedData: validated.mapped,
      outcome,
      errors,
      warnings: validated.warnings,
      matchedLeadId,
      duplicateAction: input.duplicateAction ?? (outcome === "DUPLICATE" ? row.duplicateAction ?? batch.defaultDuplicateAction : null),
    },
  });

  return getImportBatch(user, id, { page: 1, pageSize: 50 });
}

export async function commitImport(user: LiveUser, id: string, ip: string | null) {
  const batch = await findBatch(user, id);
  if (!batch) {
    throw new ImportRuleError("not_found", "That import does not exist.", 404);
  }
  if (batch.status !== "VALIDATED") {
    throw new ImportRuleError("invalid", "Validate the file before committing.", 409);
  }

  await getDb().importBatch.update({
    where: { id },
    data: { status: "QUEUED", processedRows: 0, errorMessage: null },
  });
  await enqueueImport(id);
  await writeAudit({
    actorId: user.id,
    action: "IMPORT_COMMITTED",
    entity: "ImportBatch",
    entityId: id,
    ip,
  });
  return getImportBatch(user, id, { page: 1, pageSize: 50 });
}

export async function undoImport(user: LiveUser, id: string, ip: string | null) {
  const batch = await findBatch(user, id);
  if (!batch) {
    throw new ImportRuleError("not_found", "That import does not exist.", 404);
  }
  if (user.role !== "ADMIN" && batch.userId !== user.id) {
    throw new ImportRuleError("forbidden", "You can undo only your own imports.", 403);
  }
  if (batch.status !== "COMPLETED") {
    throw new ImportRuleError("invalid", "Only a completed import can be undone.", 409);
  }

  const used = await getDb().lead.findFirst({
    where: {
      importBatchId: id,
      OR: [{ timesExported: { gt: 0 } }, { timesContacted: { gt: 0 } }, { lastExportedAt: { not: null } }, { lastContactedAt: { not: null } }],
    },
  });
  if (used) {
    throw new ImportRuleError("in_use", "This import cannot be undone because some leads were exported or contacted.", 409);
  }

  const updatedRows = await getDb().importRow.findMany({
    where: { batchId: id, outcome: "UPDATED", matchedLeadId: { not: null } },
  });
  for (const row of updatedRows) {
    const previous = asMapped(row.previousData);
    if (!row.matchedLeadId || !previous) {
      continue;
    }
    await getDb().lead.update({
      where: { id: row.matchedLeadId },
      data: {
        firstName: previous.firstName || null,
        lastName: previous.lastName || null,
        companyName: previous.companyName,
        email: previous.email,
        industry: previous.industry || null,
        website: previous.website || null,
        employeeCountRaw: previous.employeeCountRaw || null,
        gapsFindings: previous.gapsFindings || null,
        poc: previous.poc || null,
        designation: previous.designation || null,
        pocLinkedin: previous.pocLinkedin || null,
        companyLinkedin: previous.companyLinkedin || null,
        possibleSolutions: previous.possibleSolutions || null,
        templateSrNo: previous.templateSrNo || null,
      },
    });
  }

  await getDb().lead.deleteMany({ where: { importBatchId: id } });
  await getDb().importBatch.update({
    where: { id },
    data: { status: "UNDONE" },
  });
  await writeAudit({
    actorId: user.id,
    action: "IMPORT_UNDONE",
    entity: "ImportBatch",
    entityId: id,
    ip,
  });
  return getImportBatch(user, id, { page: 1, pageSize: 50 });
}

export async function failedRowsWorkbook(user: LiveUser, id: string) {
  const batch = await findBatch(user, id);
  if (!batch) {
    throw new ImportRuleError("not_found", "That import does not exist.", 404);
  }
  const rows = await getDb().importRow.findMany({
    where: { batchId: id, outcome: { in: ["FAILED", "ERROR"] } },
    orderBy: { rowNumber: "asc" },
  });
  return { batch, rows };
}

export async function deleteStoredFile(batchId: string) {
  await getDb().importBatch.update({
    where: { id: batchId },
    data: { fileBytes: null, storedPath: null },
  });
}

export { ImportFileError };
