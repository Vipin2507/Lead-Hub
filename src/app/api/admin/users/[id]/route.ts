import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { updateUserSchema } from "@/lib/schemas/auth";
import { getUser, listUserActivity, updateUser, UserRuleError } from "@/lib/users";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await requireApiUser({ permission: "users:manage" });
  if ("response" in access) {
    return access.response;
  }

  const { id } = await context.params;
  const user = await getUser(id);
  if (!user) {
    return apiError(404, "not_found", "That user does not exist.");
  }

  const activity = await listUserActivity(id);
  return apiData({ user, activity });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "users:manage" });
  if ("response" in access) {
    return access.response;
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the user details.", fieldErrors(parsed.error.issues));
  }

  const { id } = await context.params;
  try {
    const user = await updateUser(id, parsed.data, access.user.id, clientIp(request.headers));
    return apiData(user);
  } catch (error) {
    if (error instanceof UserRuleError) {
      return apiError(error.status, error.code, error.message);
    }
    throw error;
  }
}
