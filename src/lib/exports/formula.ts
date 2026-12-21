const formulaPrefix = /^[=+\-@\t\r]/;

export function escapeExportCell(value: string): string {
  if (formulaPrefix.test(value)) {
    return `'${value}`;
  }
  return value;
}

export function isValidExportEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}
