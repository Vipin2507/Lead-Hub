import { apiData, apiError, fieldErrors } from "@/lib/api";
import { requireApiUser } from "@/lib/auth/api-auth";
import { ImportRuleError, getImportBatch } from "@/lib/imports/service";
import { importRowsQuerySchema } from "@/lib/schemas/import";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await requireApiUser({ permission: "leads:read" });
  if ("response" in access) {
    return access.response;
  }

  const { id } = await context.params;
  const url = new URL(request.url);
  const parsed = importRowsQuerySchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the import query.", fieldErrors(parsed.error.issues));
  }

  try {
    const result = await getImportBatch(access.user, id, parsed.data);
    if (!result) {
      return apiError(404, "not_found", "That import does not exist.");
    }
    return apiData(result);
  } catch (error) {
    if (error instanceof ImportRuleError) {
      return apiError(error.status, error.code, error.message, error.fields);
    }
    throw error;
  }
}
