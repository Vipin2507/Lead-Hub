import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { createExport, ExportRuleError, listExports } from "@/lib/exports/service";
import { exportCreateSchema } from "@/lib/schemas/export";

export async function GET() {
  const access = await requireApiUser({ permission: "exports:read" });
  if ("response" in access) {
    return access.response;
  }

  const exports = await listExports(access.user);
  return apiData(exports, { total: exports.length });
}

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
  const parsed = exportCreateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the export fields.", fieldErrors(parsed.error.issues));
  }

  try {
    const result = await createExport(access.user, parsed.data, clientIp(request.headers));
    return apiData(result.export, { preview: result.preview }, 201);
  } catch (error) {
    if (error instanceof ExportRuleError) {
      return apiError(error.status, error.code, error.message, error.fields);
    }
    throw error;
  }
}
