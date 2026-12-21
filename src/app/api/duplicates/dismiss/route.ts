import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { dismissDuplicate, DuplicateRuleError } from "@/lib/duplicates/service";
import { duplicateDismissSchema } from "@/lib/schemas/duplicate";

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
  const parsed = duplicateDismissSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the duplicate pair.", fieldErrors(parsed.error.issues));
  }

  try {
    const result = await dismissDuplicate(access.user, parsed.data, clientIp(request.headers));
    return apiData(result);
  } catch (error) {
    if (error instanceof DuplicateRuleError) {
      return apiError(error.status, error.code, error.message, error.fields);
    }
    throw error;
  }
}
