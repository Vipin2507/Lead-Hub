import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { updateProfileSchema } from "@/lib/schemas/profile";
import { getUser, updateOwnProfile, UserRuleError } from "@/lib/users";

export async function GET() {
  const access = await requireApiUser();
  if ("response" in access) {
    return access.response;
  }

  const user = await getUser(access.user.id);
  if (!user) {
    return apiError(404, "not_found", "That user does not exist.");
  }
  return apiData(user);
}

export async function PATCH(request: Request) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser();
  if ("response" in access) {
    return access.response;
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the profile details.", fieldErrors(parsed.error.issues));
  }

  try {
    const user = await updateOwnProfile(access.user.id, parsed.data.name, clientIp(request.headers));
    return apiData(user);
  } catch (error) {
    if (error instanceof UserRuleError) {
      return apiError(error.status, error.code, error.message);
    }
    throw error;
  }
}
