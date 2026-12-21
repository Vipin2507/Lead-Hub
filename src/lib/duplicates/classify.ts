import { personName } from "../leads/normalize";
import type { DuplicateKind } from "./pair";

export type MatchLead = {
  normalizedEmail: string;
  pocLinkedin: string | null;
  companyDomain: string | null;
  normalizedCompany: string;
  firstName: string | null;
  lastName: string | null;
};

export function trigrams(value: string): Set<string> {
  const padded = `  ${value} `;
  const grams = new Set<string>();
  for (let index = 0; index <= padded.length - 3; index += 1) {
    grams.add(padded.slice(index, index + 3));
  }
  return grams;
}

export function trigramSimilarity(left: string, right: string): number {
  if (!left && !right) {
    return 1;
  }
  const leftGrams = trigrams(left);
  const rightGrams = trigrams(right);
  if (leftGrams.size === 0 || rightGrams.size === 0) {
    return 0;
  }
  let shared = 0;
  for (const gram of leftGrams) {
    if (rightGrams.has(gram)) {
      shared += 1;
    }
  }
  return shared / (leftGrams.size + rightGrams.size - shared);
}

export function classifyPair(left: MatchLead, right: MatchLead): DuplicateKind | null {
  const leftLinkedin = left.pocLinkedin?.trim() || null;
  const rightLinkedin = right.pocLinkedin?.trim() || null;
  if (left.normalizedEmail === right.normalizedEmail || (leftLinkedin && leftLinkedin === rightLinkedin)) {
    return "exact";
  }

  const leftName = personName(left.firstName, left.lastName);
  const rightName = personName(right.firstName, right.lastName);
  const sameDomain = Boolean(left.companyDomain && left.companyDomain === right.companyDomain);

  if (sameDomain && leftName && leftName === rightName) {
    return "probable";
  }

  if (
    leftName &&
    rightName &&
    trigramSimilarity(left.normalizedCompany, right.normalizedCompany) >= 0.8 &&
    trigramSimilarity(leftName, rightName) >= 0.8
  ) {
    return "possible";
  }

  if (sameDomain && leftName !== rightName) {
    return "same-company";
  }

  return null;
}
