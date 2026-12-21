const freeEmailDomains = new Set([
  "gmail.com",
  "yahoo.com",
  "outlook.com",
  "hotmail.com",
  "icloud.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "live.com",
  "msn.com",
]);

const companySuffixes = /\b(pvt|ltd|llp|inc|llc|limited|private|co|corp|corporation)\b/g;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeUrl(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withProtocol);
    const host = url.hostname.replace(/^www\./i, "").toLowerCase();
    const path = url.pathname.replace(/\/+$/, "");
    return `${host}${path}`.toLowerCase();
  } catch {
    return trimmed.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");
  }
}

export function hostFromWebsite(website: string | null | undefined): string | null {
  const normalized = normalizeUrl(website);
  if (!normalized) {
    return null;
  }
  return normalized.split("/")[0] ?? null;
}

export function companyDomain(website: string | null | undefined, email: string | null | undefined): string | null {
  const fromWebsite = hostFromWebsite(website);
  if (fromWebsite) {
    return fromWebsite;
  }
  const domain = email?.split("@")[1]?.trim().toLowerCase() ?? null;
  if (!domain || freeEmailDomains.has(domain)) {
    return null;
  }
  return domain;
}

export function normalizeCompany(name: string): string {
  return name
    .toLowerCase()
    .replace(/[.,]/g, " ")
    .replace(companySuffixes, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseEmployeeCount(raw: string | null | undefined): {
  min: number | null;
  max: number | null;
} {
  if (!raw?.trim()) {
    return { min: null, max: null };
  }
  const text = raw.trim().toLowerCase().replace(/,/g, "");
  const range = text.match(/^(\d+)\s*(?:-|–|to)\s*(\d+)$/);
  if (range?.[1] && range[2]) {
    return { min: Number(range[1]), max: Number(range[2]) };
  }
  const plus = text.match(/^(\d+)\s*\+$/);
  if (plus?.[1]) {
    return { min: Number(plus[1]), max: null };
  }
  const single = text.match(/^(\d+)$/);
  if (single?.[1]) {
    const value = Number(single[1]);
    return { min: value, max: value };
  }
  return { min: null, max: null };
}

export function personName(firstName: string | null | undefined, lastName: string | null | undefined): string {
  return `${firstName ?? ""} ${lastName ?? ""}`.trim().toLowerCase().replace(/\s+/g, " ");
}
