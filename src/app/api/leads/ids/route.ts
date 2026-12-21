import { apiData, apiError, fieldErrors } from "@/lib/api";
import { requireApiUser } from "@/lib/auth/api-auth";
import { LeadRuleError, listMatchingLeadIds } from "@/lib/leads/service";
import { leadQuerySchema } from "@/lib/schemas/lead";

export async function GET(request: Request) {
  const access = await requireApiUser({ permission: "leads:read" });
  if ("response" in access) {
    return access.response;
  }

  const url = new URL(request.url);
  const parsed = leadQuerySchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the lead query.", fieldErrors(parsed.error.issues));
  }

  try {
    const ids = await listMatchingLeadIds(access.user, parsed.data);
    return apiData(ids, { total: ids.length });
  } catch (error) {
    if (error instanceof LeadRuleError) {
      return apiError(error.status, error.code, error.message, error.fields);
    }
    throw error;
  }
}
