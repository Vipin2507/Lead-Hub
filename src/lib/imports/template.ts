import ExcelJS from "exceljs";
import { leadImportFields, leadImportHeaders } from "@/lib/imports/fields";

export async function sampleTemplateBuffer(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Leads");
  sheet.addRow(leadImportFields.map((field) => leadImportHeaders[field]));
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
