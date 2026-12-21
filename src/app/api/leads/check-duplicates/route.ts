import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { checkDuplicates } from "@/lib/leads/service";
import { duplicateCheckSchema } from "@/lib/schemas/lead";

export async function POST(request: Request) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "leads:read" });
  if ("response" in access) {
    return access.response;
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = duplicateCheckSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the duplicate fields.", fieldErrors(parsed.error.issues));
  }

  const notices = await checkDuplicates(access.user, parsed.data);
  return apiData(notices);
}
