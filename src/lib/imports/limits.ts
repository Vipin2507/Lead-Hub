const DEFAULT_MAX_IMPORT_BYTES = 20 * 1024 * 1024;
const AMPLIFY_MAX_IMPORT_BYTES = 5 * 1024 * 1024;

function parsePositiveInt(value: string | undefined): number | null {
  if (!value) {
    return null;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

export function maxImportBytes(): number {
  const configured = parsePositiveInt(process.env.MAX_IMPORT_BYTES) ?? parsePositiveInt(process.env.NEXT_PUBLIC_MAX_IMPORT_BYTES);
  if (configured) {
    return configured;
  }
  if (process.env.AMPLIFY_APP_URL || process.env.AWS_EXECUTION_ENV) {
    return AMPLIFY_MAX_IMPORT_BYTES;
  }
  return DEFAULT_MAX_IMPORT_BYTES;
}

export function maxImportMegabytes(): number {
  return Math.floor(maxImportBytes() / (1024 * 1024));
}
