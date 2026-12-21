import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { archiveList, getList, ListRuleError, updateList } from "@/lib/lists/service";
import { listPatchSchema } from "@/lib/schemas/list";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await requireApiUser({ permission: "leads:read" });
  if ("response" in access) {
    return access.response;
  }

  const { id } = await context.params;
  const list = await getList(access.user, id);
  if (!list) {
    return apiError(404, "not_found", "That list does not exist.");
  }
  return apiData(list);
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "lists:create" });
  if ("response" in access) {
    return access.response;
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = listPatchSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the list fields.", fieldErrors(parsed.error.issues));
  }

  const { id } = await context.params;
  try {
    const list = await updateList(access.user, id, parsed.data, clientIp(request.headers));
    return apiData(list);
  } catch (error) {
    if (error instanceof ListRuleError) {
      return apiError(error.status, error.code, error.message, error.fields);
    }
    throw error;
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "lists:create" });
  if ("response" in access) {
    return access.response;
  }

  const { id } = await context.params;
  try {
    const list = await archiveList(access.user, id, clientIp(request.headers));
    return apiData(list);
  } catch (error) {
    if (error instanceof ListRuleError) {
      return apiError(error.status, error.code, error.message, error.fields);
    }
    throw error;
  }
}
