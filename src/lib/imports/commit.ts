import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import type { MappedImportRow } from "@/lib/imports/map";
import { deleteStoredFile } from "@/lib/imports/service";
import {
  companyDomain,
  normalizeCompany,
  normalizeEmail,
  normalizeUrl,
  parseEmployeeCount,
} from "@/lib/leads/normalize";

type Issue = { field?: string; message?: string };

function issues(value: Prisma.JsonValue | null): Issue[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is Issue => Boolean(item) && typeof item === "object" && !Array.isArray(item));
}

function asMapped(value: Prisma.JsonValue | null): MappedImportRow | null {
  if (!value || typeof value !== "object" || Array.isArray(value) || !("email" in value)) {
    return null;
  }
  return value as MappedImportRow;
}

function blank(value: string | null | undefined): string | null {
  return value?.trim() ? value.trim() : null;
}

function leadData(mapped: MappedImportRow) {
  const email = normalizeEmail(mapped.email);
  const employees = parseEmployeeCount(mapped.employeeCountRaw);
  return {
    firstName: blank(mapped.firstName),
    lastName: blank(mapped.lastName),
    companyName: mapped.companyName.trim(),
    email,
    normalizedEmail: email,
    industry: blank(mapped.industry),
    website: mapped.website ? normalizeUrl(mapped.website) : null,
    employeeCountRaw: blank(mapped.employeeCountRaw),
    employeeMin: employees.min,
    employeeMax: employees.max,
    gapsFindings: blank(mapped.gapsFindings),
    poc: blank(mapped.poc),
    designation: blank(mapped.designation),
    pocLinkedin: mapped.pocLinkedin ? normalizeUrl(mapped.pocLinkedin) : null,
    companyLinkedin: mapped.companyLinkedin ? normalizeUrl(mapped.companyLinkedin) : null,
    possibleSolutions: blank(mapped.possibleSolutions),
    templateSrNo: blank(mapped.templateSrNo),
    companyDomain: companyDomain(mapped.website, email),
    normalizedCompany: normalizeCompany(mapped.companyName),
    customFields: mapped.customFields,
  };
}

function snapshot(lead: {
  firstName: string | null;
  lastName: string | null;
  companyName: string;
  email: string;
  industry: string | null;
  website: string | null;
  employeeCountRaw: string | null;
  gapsFindings: string | null;
  poc: string | null;
  designation: string | null;
  pocLinkedin: string | null;
  companyLinkedin: string | null;
  possibleSolutions: string | null;
  templateSrNo: string | null;
}): MappedImportRow {
  return {
    firstName: lead.firstName ?? "",
    lastName: lead.lastName ?? "",
    companyName: lead.companyName,
    email: lead.email,
    industry: lead.industry ?? "",
    website: lead.website ?? "",
    employeeCountRaw: lead.employeeCountRaw ?? "",
    gapsFindings: lead.gapsFindings ?? "",
    poc: lead.poc ?? "",
    designation: lead.designation ?? "",
    pocLinkedin: lead.pocLinkedin ?? "",
    companyLinkedin: lead.companyLinkedin ?? "",
    possibleSolutions: lead.possibleSolutions ?? "",
    templateSrNo: lead.templateSrNo ?? "",
    customFields: {},
  };
}

function fillEmpty(current: ReturnType<typeof snapshot>, incoming: ReturnType<typeof leadData>) {
  return {
    firstName: current.firstName ? current.firstName : incoming.firstName,
    lastName: current.lastName ? current.lastName : incoming.lastName,
    companyName: current.companyName || incoming.companyName,
    email: current.email || incoming.email,
    industry: current.industry ? current.industry : incoming.industry,
    website: current.website ? current.website : incoming.website,
    employeeCountRaw: current.employeeCountRaw ? current.employeeCountRaw : incoming.employeeCountRaw,
    gapsFindings: current.gapsFindings ? current.gapsFindings : incoming.gapsFindings,
    poc: current.poc ? current.poc : incoming.poc,
    designation: current.designation ? current.designation : incoming.designation,
    pocLinkedin: current.pocLinkedin ? current.pocLinkedin : incoming.pocLinkedin,
    companyLinkedin: current.companyLinkedin ? current.companyLinkedin : incoming.companyLinkedin,
    possibleSolutions: current.possibleSolutions ? current.possibleSolutions : incoming.possibleSolutions,
    templateSrNo: current.templateSrNo ? current.templateSrNo : incoming.templateSrNo,
  };
}

export async function processImportBatch(batchId: string): Promise<void> {
  const db = getDb();
  const batch = await db.importBatch.findUnique({ where: { id: batchId } });
  if (!batch || !["QUEUED", "RUNNING"].includes(batch.status)) {
    return;
  }

  await db.importBatch.update({ where: { id: batchId }, data: { status: "RUNNING" } });

  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  let failed = 0;
  let processed = 0;

  try {
    const pageSize = 200;
    let cursor: string | undefined;

    for (;;) {
      const rows = await db.importRow.findMany({
        where: { batchId },
        orderBy: { id: "asc" },
        take: pageSize,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      if (rows.length === 0) {
        break;
      }

      for (const row of rows) {
        processed += 1;
        const mapped = asMapped(row.mappedData);
        const rowIssues = issues(row.errors);
        const blocked = rowIssues.some((issue) => issue.message?.startsWith("Already exists"));

        if (row.outcome === "SKIPPED" || !mapped) {
          skipped += 1;
          continue;
        }
        if (row.outcome === "ERROR" || blocked) {
          failed += 1;
          if (row.outcome !== "ERROR") {
            await db.importRow.update({ where: { id: row.id }, data: { outcome: "FAILED" } });
          }
          continue;
        }

        if (row.outcome === "DUPLICATE") {
          const action = row.duplicateAction ?? batch.defaultDuplicateAction;
          if (action === "skip" || !row.matchedLeadId) {
            skipped += 1;
            await db.importRow.update({ where: { id: row.id }, data: { outcome: "SKIPPED" } });
            continue;
          }

          const current = await db.lead.findUnique({ where: { id: row.matchedLeadId } });
          if (!current || current.archivedAt) {
            skipped += 1;
            await db.importRow.update({ where: { id: row.id }, data: { outcome: "SKIPPED" } });
            continue;
          }

          const incoming = leadData(mapped);
          const next = action === "fill" ? fillEmpty(snapshot(current), incoming) : incoming;
          await db.lead.update({
            where: { id: current.id },
            data: {
              ...next,
              normalizedEmail: normalizeEmail(next.email),
              normalizedCompany: normalizeCompany(next.companyName),
              companyDomain: companyDomain(next.website, next.email),
              employeeMin: parseEmployeeCount(next.employeeCountRaw).min,
              employeeMax: parseEmployeeCount(next.employeeCountRaw).max,
              customFields: mapped.customFields,
            },
          });
          await db.importRow.update({
            where: { id: row.id },
            data: { outcome: "UPDATED", previousData: snapshot(current) },
          });
          await db.leadEvent.create({
            data: { leadId: current.id, userId: batch.userId, type: "UPDATED", note: "Updated by import." },
          });
          updated += 1;
          continue;
        }

        const created = await db.lead.create({
          data: {
            ...leadData(mapped),
            ownerId: batch.userId,
            importBatchId: batch.id,
            status: "NEW",
          },
        });
        await db.importRow.update({
          where: { id: row.id },
          data: { outcome: "INSERTED", matchedLeadId: created.id },
        });
        await db.leadEvent.create({
          data: { leadId: created.id, userId: batch.userId, type: "CREATED", note: "Imported from a file." },
        });
        inserted += 1;
      }

      cursor = rows[rows.length - 1]?.id;
      await db.importBatch.update({
        where: { id: batchId },
        data: { processedRows: processed, inserted, updated, skipped, failed },
      });
    }

    await deleteStoredFile(batch.id);
    await db.importBatch.update({
      where: { id: batchId },
      data: {
        status: "COMPLETED",
        storedPath: null,
        fileBytes: null,
        processedRows: processed,
        inserted,
        updated,
        skipped,
        failed,
        totalRows: processed,
      },
    });
  } catch (error) {
    await db.importBatch.update({
      where: { id: batchId },
      data: {
        status: "FAILED",
        processedRows: processed,
        inserted,
        updated,
        skipped,
        failed,
        errorMessage: error instanceof Error ? error.message : "The import failed.",
      },
    });
    throw error;
  }
}
