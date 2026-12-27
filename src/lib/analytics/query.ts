import { leadStatuses, type LeadStatus } from "../schemas/lead";

export const unknownIndustry = "__unknown__";

export const analyticsUsages = ["unused", "exported", "contacted", "replied"] as const;

export type AnalyticsUsage = (typeof analyticsUsages)[number];

export const analyticsUsageLabels: Record<AnalyticsUsage, string> = {
  unused: "Unused",
  exported: "Exported",
  contacted: "Contacted",
  replied: "Replied",
};

export const leadStatusLabels: Record<LeadStatus, string> = {
  NEW: "New",
  IN_LIST: "In list",
  EXPORTED: "Exported",
  CONTACTED: "Contacted",
  REPLIED: "Replied",
  INTERESTED: "Interested",
  NOT_INTERESTED: "Not interested",
  BOUNCED: "Bounced",
  UNSUBSCRIBED: "Unsubscribed",
};

export function isLeadStatus(value: string): value is LeadStatus {
  return (leadStatuses as readonly string[]).includes(value);
}

export function isAnalyticsUsage(value: string): value is AnalyticsUsage {
  return (analyticsUsages as readonly string[]).includes(value);
}

export const analyticsQueryKeys = ["from", "to", "ownerId", "status", "industry", "usage"] as const;

export function analyticsSearchParams(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams();
  for (const key of analyticsQueryKeys) {
    const value = params.get(key);
    if (value) {
      next.set(key, value);
    }
  }
  return next;
}

export function analyticsQueryString(params: URLSearchParams): string {
  const encoded = analyticsSearchParams(params).toString();
  return encoded ? `?${encoded}` : "";
}
