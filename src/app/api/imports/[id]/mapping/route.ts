import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { ImportFileError, ImportRuleError, updateImportMapping } from "@/lib/imports/service";
import { importMappingSchema } from "@/lib/schemas/import";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "leads:write" });
  if ("response" in access) {
    return access.response;
  }

  const { id } = await context.params;
  const body: unknown = await request.json().catch(() => null);
  const parsed = importMappingSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the column mapping.", fieldErrors(parsed.error.issues));
  }

  try {
    const result = await updateImportMapping(access.user, id, parsed.data);
    return apiData(result);
  } catch (error) {
    if (error instanceof ImportRuleError) {
      return apiError(error.status, error.code, error.message, error.fields);
    }
    if (error instanceof ImportFileError) {
      return apiError(error.status, error.code, error.message);
    }
    throw error;
  }
}
