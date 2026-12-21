import { personName } from "../leads/normalize";
import { trigramSimilarity } from "./classify";
import { pairKey } from "./pair";

export type PossibleLead = {
  id: string;
  normalizedCompany: string;
  firstName: string | null;
  lastName: string | null;
};

export type PossiblePair = {
  leftId: string;
  rightId: string;
};

const maxBucket = 40;
const maxComparisons = 200_000;

function addToBucket(buckets: Map<string, PossibleLead[]>, key: string, lead: PossibleLead) {
  const list = buckets.get(key) ?? [];
  list.push(lead);
  buckets.set(key, list);
}

function considerPair(
  left: PossibleLead,
  right: PossibleLead,
  seen: Set<string>,
  pairs: PossiblePair[],
  limit: number,
  budget: { comparisons: number },
): boolean {
  const key = pairKey(left.id, right.id);
  if (seen.has(key)) {
    return pairs.length >= limit || budget.comparisons >= maxComparisons;
  }
  if (seen.size >= maxComparisons) {
    return true;
  }
  seen.add(key);
  budget.comparisons += 1;
  const leftPerson = personName(left.firstName, left.lastName);
  const rightPerson = personName(right.firstName, right.lastName);
  if (!leftPerson || !rightPerson) {
    return pairs.length >= limit || budget.comparisons >= maxComparisons;
  }
  if (
    trigramSimilarity(left.normalizedCompany, right.normalizedCompany) >= 0.8 &&
    trigramSimilarity(leftPerson, rightPerson) >= 0.8
  ) {
    pairs.push(left.id < right.id ? { leftId: left.id, rightId: right.id } : { leftId: right.id, rightId: left.id });
  }
  return pairs.length >= limit || budget.comparisons >= maxComparisons;
}

function compareBucket(
  list: PossibleLead[],
  seen: Set<string>,
  pairs: PossiblePair[],
  limit: number,
  budget: { comparisons: number },
): boolean {
  for (let leftIndex = 0; leftIndex < list.length; leftIndex += 1) {
    const left = list[leftIndex];
    if (!left) {
      continue;
    }
    for (let rightIndex = leftIndex + 1; rightIndex < list.length; rightIndex += 1) {
      const right = list[rightIndex];
      if (!right) {
        continue;
      }
      if (considerPair(left, right, seen, pairs, limit, budget)) {
        return true;
      }
    }
  }
  return false;
}

function splitLargeBucket(list: PossibleLead[]): PossibleLead[][] {
  const nested = new Map<string, PossibleLead[]>();
  for (const lead of list) {
    const person = personName(lead.firstName, lead.lastName);
    addToBucket(nested, `${person.slice(0, 6)}|${lead.normalizedCompany.slice(0, 6)}`, lead);
  }
  return [...nested.values()].filter((group) => group.length > 1 && group.length <= maxBucket);
}

export function findPossiblePairs(leads: PossibleLead[], limit = 400): PossiblePair[] {
  const buckets = new Map<string, PossibleLead[]>();
  for (const lead of leads) {
    const person = personName(lead.firstName, lead.lastName);
    if (!person) {
      continue;
    }
    addToBucket(buckets, `p:${person}`, lead);
    addToBucket(buckets, `c:${lead.normalizedCompany}`, lead);
    addToBucket(buckets, `b:${person.slice(0, 4)}|${lead.normalizedCompany.slice(0, 4)}`, lead);
  }

  const seen = new Set<string>();
  const pairs: PossiblePair[] = [];
  const budget = { comparisons: 0 };
  for (const list of buckets.values()) {
    if (list.length < 2) {
      continue;
    }
    const groups = list.length > maxBucket ? splitLargeBucket(list) : [list];
    for (const group of groups) {
      if (compareBucket(group, seen, pairs, limit, budget)) {
        return pairs;
      }
    }
  }
  return pairs;
}
