import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { ImportRuleError, patchImportRow } from "@/lib/imports/service";
import { importRowPatchSchema } from "@/lib/schemas/import";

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
  const parsed = importRowPatchSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the row changes.", fieldErrors(parsed.error.issues));
  }

  try {
    const result = await patchImportRow(access.user, id, parsed.data);
    return apiData(result);
  } catch (error) {
    if (error instanceof ImportRuleError) {
      return apiError(error.status, error.code, error.message, error.fields);
    }
    throw error;
  }
}
