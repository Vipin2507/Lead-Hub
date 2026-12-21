import { apiData, apiError, fieldErrors } from "@/lib/api";
import { requireApiUser } from "@/lib/auth/api-auth";
import { listDuplicates } from "@/lib/duplicates/service";
import { duplicateQuerySchema } from "@/lib/schemas/duplicate";

export async function GET(request: Request) {
  const access = await requireApiUser({ permission: "leads:read" });
  if ("response" in access) {
    return access.response;
  }

  const url = new URL(request.url);
  const parsed = duplicateQuerySchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the duplicate query.", fieldErrors(parsed.error.issues));
  }

  const result = await listDuplicates(access.user, parsed.data);
  return apiData(result.pairs, { ...result.meta, history: result.history });
}
