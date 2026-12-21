import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { combineLists, ListRuleError } from "@/lib/lists/service";
import { listCombineSchema } from "@/lib/schemas/list";

export async function POST(request: Request) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "lists:create" });
  if ("response" in access) {
    return access.response;
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = listCombineSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the combine request.", fieldErrors(parsed.error.issues));
  }

  try {
    const list = await combineLists(access.user, parsed.data, clientIp(request.headers));
    return apiData(list, {}, 201);
  } catch (error) {
    if (error instanceof ListRuleError) {
      return apiError(error.status, error.code, error.message, error.fields);
    }
    throw error;
  }
}
