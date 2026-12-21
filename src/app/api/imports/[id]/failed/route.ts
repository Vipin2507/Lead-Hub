import ExcelJS from "exceljs";
import { apiError } from "@/lib/api";
import { requireApiUser } from "@/lib/auth/api-auth";
import { failedRowsWorkbook, ImportRuleError } from "@/lib/imports/service";

function issueText(value: unknown): string {
  if (!Array.isArray(value)) {
    return "";
  }
  return value
    .map((item) => (item && typeof item === "object" && "message" in item ? String(item.message) : ""))
    .filter(Boolean)
    .join("; ");
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await requireApiUser({ permission: "leads:read" });
  if ("response" in access) {
    return access.response;
  }

  const { id } = await context.params;
  try {
    const result = await failedRowsWorkbook(access.user, id);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Failed rows");
    const headers = Array.from(
      new Set(result.rows.flatMap((row) => (row.rawData && typeof row.rawData === "object" && !Array.isArray(row.rawData) ? Object.keys(row.rawData) : []))),
    );
    sheet.addRow([...headers, "Reason"]);
    sheet.getRow(1).font = { bold: true };
    sheet.views = [{ state: "frozen", ySplit: 1 }];

    for (const row of result.rows) {
      const raw = row.rawData && typeof row.rawData === "object" && !Array.isArray(row.rawData) ? (row.rawData as Record<string, unknown>) : {};
      sheet.addRow([...headers.map((header) => String(raw[header] ?? "")), issueText(row.errors) || "The row failed."]);
    }

    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="failed-${result.batch.fileName.replace(/[^\w.-]+/g, "_")}.xlsx"`,
      },
    });
  } catch (error) {
    if (error instanceof ImportRuleError) {
      return apiError(error.status, error.code, error.message);
    }
    throw error;
  }
}
