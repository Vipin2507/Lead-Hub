import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { addListMembers, ListRuleError, removeListMembers } from "@/lib/lists/service";
import { listMembersSchema } from "@/lib/schemas/list";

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
  const parsed = listMembersSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Choose leads to add.", fieldErrors(parsed.error.issues));
  }

  const { id } = await context.params;
  try {
    const list = await addListMembers(access.user, id, parsed.data, clientIp(request.headers));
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

  const body: unknown = await request.json().catch(() => null);
  const parsed = listMembersSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Choose leads to remove.", fieldErrors(parsed.error.issues));
  }

  const { id } = await context.params;
  try {
    const list = await removeListMembers(access.user, id, parsed.data, clientIp(request.headers));
    return apiData(list);
  } catch (error) {
    if (error instanceof ListRuleError) {
      return apiError(error.status, error.code, error.message, error.fields);
    }
    throw error;
  }
}
