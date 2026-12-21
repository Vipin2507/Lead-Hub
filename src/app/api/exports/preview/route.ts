import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { ExportRuleError, previewExport } from "@/lib/exports/service";
import { exportPreviewSchema } from "@/lib/schemas/export";

export async function POST(request: Request) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "exports:read" });
  if ("response" in access) {
    return access.response;
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = exportPreviewSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the export preview.", fieldErrors(parsed.error.issues));
  }

  try {
    const preview = await previewExport(access.user, parsed.data);
    return apiData(preview);
  } catch (error) {
    if (error instanceof ExportRuleError) {
      return apiError(error.status, error.code, error.message, error.fields);
    }
    throw error;
  }
}
