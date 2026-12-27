import { unknownIndustry, type AnalyticsUsage } from "@/lib/analytics/query";
import { leadsHref } from "@/lib/analytics/links";
import type { FilterRule } from "@/lib/schemas/filter";
import type { LeadStatus } from "@/lib/schemas/lead";

export type DashboardScope = {
  from: string;
  to: string;
  ownerId?: string;
  status?: LeadStatus;
  industry?: string;
  usage?: AnalyticsUsage;
};

function usageRules(usage: AnalyticsUsage): FilterRule[] {
  if (usage === "unused") {
    return [
      { field: "timesExported", op: "is", value: 0 },
      { field: "timesContacted", op: "is", value: 0 },
      { field: "status", op: "in_list", value: ["NEW", "IN_LIST", "EXPORTED"] },
    ];
  }
  if (usage === "exported") {
    return [{ field: "timesExported", op: "is_not", value: 0 }];
  }
  if (usage === "contacted") {
    return [{ field: "timesContacted", op: "is_not", value: 0 }];
  }
  return [{ field: "status", op: "in_list", value: ["REPLIED", "INTERESTED", "NOT_INTERESTED"] }];
}

export function dashboardLeadsHref(scope: DashboardScope, extra: FilterRule[] = []): string {
  const rules: FilterRule[] = [
    { field: "createdAt", op: "custom_range", value: { from: scope.from, to: scope.to } },
  ];
  if (scope.ownerId) {
    rules.push({ field: "ownerId", op: "is", value: scope.ownerId });
  }
  if (scope.status) {
    rules.push({ field: "status", op: "is", value: scope.status });
  }
  if (scope.industry === unknownIndustry) {
    rules.push({ field: "industry", op: "empty" });
  } else if (scope.industry) {
    rules.push({ field: "industry", op: "is", value: scope.industry });
  }
  if (scope.usage) {
    rules.push(...usageRules(scope.usage));
  }
  rules.push(...extra);
  return leadsHref(rules);
}
