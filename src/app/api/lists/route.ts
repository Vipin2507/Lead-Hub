import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { createList, listLists, ListRuleError } from "@/lib/lists/service";
import { listWriteSchema } from "@/lib/schemas/list";

export async function GET() {
  const access = await requireApiUser({ permission: "leads:read" });
  if ("response" in access) {
    return access.response;
  }

  const lists = await listLists(access.user);
  return apiData(lists, { total: lists.length });
}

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
  const parsed = listWriteSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the list fields.", fieldErrors(parsed.error.issues));
  }

  try {
    const list = await createList(access.user, parsed.data, clientIp(request.headers));
    return apiData(list, {}, 201);
  } catch (error) {
    if (error instanceof ListRuleError) {
      return apiError(error.status, error.code, error.message, error.fields);
    }
    throw error;
  }
}
