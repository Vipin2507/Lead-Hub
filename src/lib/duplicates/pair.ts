export const duplicateKinds = ["exact", "probable", "possible", "same-company"] as const;
export type DuplicateKind = (typeof duplicateKinds)[number];

export const mergeFields = [
  "firstName",
  "lastName",
  "companyName",
  "email",
  "industry",
  "website",
  "employeeCountRaw",
  "gapsFindings",
  "poc",
  "designation",
  "pocLinkedin",
  "companyLinkedin",
  "possibleSolutions",
  "templateSrNo",
  "status",
  "ownerId",
] as const;

export type MergeField = (typeof mergeFields)[number];

export function orderedPair(leftId: string, rightId: string): { leadLowId: string; leadHighId: string } {
  return leftId < rightId ? { leadLowId: leftId, leadHighId: rightId } : { leadLowId: rightId, leadHighId: leftId };
}

export function pairKey(leftId: string, rightId: string): string {
  const pair = orderedPair(leftId, rightId);
  return `${pair.leadLowId}:${pair.leadHighId}`;
}

export function kindRank(kind: DuplicateKind): number {
  return duplicateKinds.indexOf(kind);
}

export function isMergeable(kind: DuplicateKind): boolean {
  return kind !== "same-company";
}
