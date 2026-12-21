import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { ListRuleError, splitList } from "@/lib/lists/service";
import { listSplitSchema } from "@/lib/schemas/list";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "lists:create" });
  if ("response" in access) {
    return access.response;
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = listSplitSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Choose how many lists to create.", fieldErrors(parsed.error.issues));
  }

  const { id } = await context.params;
  try {
    const lists = await splitList(access.user, id, parsed.data, clientIp(request.headers));
    return apiData(lists, { total: lists.length }, 201);
  } catch (error) {
    if (error instanceof ListRuleError) {
      return apiError(error.status, error.code, error.message, error.fields);
    }
    throw error;
  }
}
