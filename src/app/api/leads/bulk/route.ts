import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { bulkLeads, LeadRuleError } from "@/lib/leads/service";
import { leadBulkSchema } from "@/lib/schemas/lead";

export async function POST(request: Request) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "leads:write" });
  if ("response" in access) {
    return access.response;
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = leadBulkSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the bulk action.", fieldErrors(parsed.error.issues));
  }

  try {
    const result = await bulkLeads(access.user, parsed.data, clientIp(request.headers));
    return apiData(result);
  } catch (error) {
    if (error instanceof LeadRuleError) {
      return apiError(error.status, error.code, error.message, error.fields);
    }
    throw error;
  }
}
