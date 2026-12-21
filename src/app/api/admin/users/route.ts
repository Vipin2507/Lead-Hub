import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { createUserSchema } from "@/lib/schemas/auth";
import { createUser, listUsers, UserRuleError } from "@/lib/users";

export async function GET() {
  const access = await requireApiUser({ permission: "users:manage" });
  if ("response" in access) {
    return access.response;
  }

  const users = await listUsers();
  return apiData(users, { total: users.length });
}

export async function POST(request: Request) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "users:manage" });
  if ("response" in access) {
    return access.response;
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the user details.", fieldErrors(parsed.error.issues));
  }

  try {
    const user = await createUser(parsed.data, access.user.id, clientIp(request.headers));
    return apiData(user, {}, 201);
  } catch (error) {
    if (error instanceof UserRuleError) {
      return apiError(error.status, error.code, error.message);
    }
    throw error;
  }
}
