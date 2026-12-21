import { apiData, apiError, fieldErrors } from "@/lib/api";
import { requireApiUser } from "@/lib/auth/api-auth";
import { listAuditLogs } from "@/lib/audit/service";
import { auditQuerySchema } from "@/lib/schemas/analytics";

export async function GET(request: Request) {
  const access = await requireApiUser({ permission: "audit:read" });
  if ("response" in access) {
    return access.response;
  }

  const url = new URL(request.url);
  const parsed = auditQuerySchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the audit query.", fieldErrors(parsed.error.issues));
  }

  const result = await listAuditLogs(access.user, parsed.data);
  return apiData(result.rows, result.meta);
}
