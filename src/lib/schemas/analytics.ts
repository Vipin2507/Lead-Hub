import { z } from "zod";
import { analyticsUsages } from "../analytics/query";
import { leadStatuses } from "./lead";

export const analyticsQuerySchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  ownerId: z.string().trim().min(1).optional(),
  status: z.enum(leadStatuses).optional(),
  industry: z.string().trim().min(1).max(200).optional(),
  usage: z.enum(analyticsUsages).optional(),
});

export const auditQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(30),
  action: z.string().trim().max(80).optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
});

export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;
export type AuditQuery = z.infer<typeof auditQuerySchema>;
