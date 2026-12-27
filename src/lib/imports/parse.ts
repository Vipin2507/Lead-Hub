import { createHash } from "node:crypto";
import ExcelJS from "exceljs";
import Papa from "papaparse";
import { cellText } from "@/lib/imports/cell";
import { maxImportBytes, maxImportMegabytes } from "@/lib/imports/limits";

export const MAX_IMPORT_ROWS = 50_000;

export class ImportFileError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export type ParsedSheet = {
  name: string;
  rows: string[][];
};

export type ParsedWorkbook = {
  kind: "xlsx" | "csv";
  sheets: ParsedSheet[];
};

export function hashBuffer(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

function extensionOf(fileName: string): string {
  const index = fileName.lastIndexOf(".");
  return index >= 0 ? fileName.slice(index).toLowerCase() : "";
}

function looksLikeZip(buffer: Buffer): boolean {
  return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;
}

function looksLikeOle(buffer: Buffer): boolean {
  return buffer.length >= 8 && buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0;
}

function looksLikeText(buffer: Buffer): boolean {
  const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
  return !sample.includes(0);
}

export function assertImportFile(fileName: string, buffer: Buffer): "xlsx" | "csv" {
  if (buffer.length === 0) {
    throw new ImportFileError("empty", "The file is empty.");
  }
  const limit = maxImportBytes();
  if (buffer.length > limit) {
    throw new ImportFileError("too_large", `Files must be ${maxImportMegabytes()} MB or smaller.`);
  }

  const extension = extensionOf(fileName);
  if (extension === ".xls") {
    throw new ImportFileError("unsupported", "Save the file as .xlsx or .csv. .xls files are not supported.");
  }
  if (extension === ".xlsm") {
    throw new ImportFileError("unsupported", "Macro-enabled .xlsm files are not supported. Save the file as .xlsx or .csv.");
  }
  if (extension !== ".xlsx" && extension !== ".csv") {
    throw new ImportFileError("unsupported", "Upload a .xlsx or .csv file.");
  }

  if (extension === ".xlsx") {
    if (looksLikeOle(buffer)) {
      throw new ImportFileError("password", "This workbook is password-protected. Remove the password and upload it again.");
    }
    if (!looksLikeZip(buffer)) {
      throw new ImportFileError("invalid", "The file content is not a valid .xlsx workbook.");
    }
    return "xlsx";
  }

  if (!looksLikeText(buffer)) {
    throw new ImportFileError("invalid", "The file content is not a valid .csv file.");
  }
  return "csv";
}

function sheetRows(worksheet: ExcelJS.Worksheet): string[][] {
  const rows: string[][] = [];
  const columnCount = Math.max(worksheet.columnCount, 1);

  worksheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    const values: string[] = [];
    for (let column = 1; column <= columnCount; column += 1) {
      const cell = row.getCell(column);
      const source = cell.isMerged && cell.master ? cell.master : cell;
      values.push(cellText(source.value ?? source.hyperlink ?? ""));
    }
    while (rows.length < rowNumber - 1) {
      rows.push(Array.from({ length: columnCount }, () => ""));
    }
    rows.push(values);
  });

  return rows;
}

async function parseXlsx(buffer: Buffer): Promise<ParsedWorkbook> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : "";
    if (message.includes("password") || message.includes("encrypt")) {
      throw new ImportFileError("password", "This workbook is password-protected. Remove the password and upload it again.");
    }
    throw new ImportFileError("invalid", "The workbook could not be read. Save it as .xlsx and try again.");
  }

  const sheets = workbook.worksheets.map((worksheet) => ({
    name: worksheet.name,
    rows: sheetRows(worksheet),
  }));

  if (sheets.length === 0) {
    throw new ImportFileError("empty", "The workbook has no sheets.");
  }

  return { kind: "xlsx", sheets };
}

function parseCsv(buffer: Buffer): ParsedWorkbook {
  const text = buffer.toString("utf8").replace(/^\uFEFF/, "");
  const parsed = Papa.parse<string[]>(text, {
    header: false,
    skipEmptyLines: false,
  });

  if (parsed.errors.length > 0 && parsed.data.length === 0) {
    throw new ImportFileError("invalid", "The CSV file could not be read.");
  }

  const rows = parsed.data.map((row) => row.map((cell) => cellText(cell)));
  return { kind: "csv", sheets: [{ name: "CSV", rows }] };
}

export async function parseImportFile(fileName: string, buffer: Buffer): Promise<ParsedWorkbook> {
  const kind = assertImportFile(fileName, buffer);
  return kind === "xlsx" ? parseXlsx(buffer) : parseCsv(buffer);
}

export function headersFromSheet(sheet: ParsedSheet, headerRow: number): string[] {
  const row = sheet.rows[headerRow - 1] ?? [];
  return row.map((header, index) => header.trim() || `Column ${index + 1}`);
}

export function dataRowsFromSheet(sheet: ParsedSheet, headerRow: number): { rowNumber: number; cells: string[] }[] {
  return sheet.rows.slice(headerRow).map((cells, index) => ({
    rowNumber: headerRow + index + 1,
    cells,
  }));
}

export function isEmptyRow(cells: string[]): boolean {
  return cells.every((cell) => cell.trim() === "");
}
