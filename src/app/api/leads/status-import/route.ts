import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { importLeadStatuses, LeadRuleError } from "@/lib/leads/service";
import { statusImportSchema } from "@/lib/schemas/export";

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
  const parsed = statusImportSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the status import.", fieldErrors(parsed.error.issues));
  }

  try {
    const result = await importLeadStatuses(access.user, parsed.data, clientIp(request.headers));
    return apiData(result);
  } catch (error) {
    if (error instanceof LeadRuleError) {
      return apiError(error.status, error.code, error.message, error.fields);
    }
    throw error;
  }
}
