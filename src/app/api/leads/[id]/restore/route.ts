import { apiData, apiError } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { LeadRuleError, restoreLead } from "@/lib/leads/service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "leads:restore" });
  if ("response" in access) {
    return access.response;
  }

  const { id } = await context.params;
  try {
    const lead = await restoreLead(access.user, id, clientIp(request.headers));
    return apiData(lead);
  } catch (error) {
    if (error instanceof LeadRuleError) {
      return apiError(error.status, error.code, error.message, error.fields);
    }
    throw error;
  }
}
