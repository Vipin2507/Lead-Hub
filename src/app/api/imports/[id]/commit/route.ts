import { apiData, apiError } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { commitImport, ImportRuleError } from "@/lib/imports/service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "leads:write" });
  if ("response" in access) {
    return access.response;
  }

  const { id } = await context.params;
  try {
    const result = await commitImport(access.user, id, clientIp(request.headers));
    return apiData(result);
  } catch (error) {
    if (error instanceof ImportRuleError) {
      return apiError(error.status, error.code, error.message, error.fields);
    }
    throw error;
  }
}
