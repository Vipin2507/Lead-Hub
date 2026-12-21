import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { addSuppression, listSuppressions, SuppressionError } from "@/lib/suppression/service";
import { suppressionWriteSchema } from "@/lib/schemas/export";

export async function GET() {
  const access = await requireApiUser({ permission: "leads:read" });
  if ("response" in access) {
    return access.response;
  }

  const rows = await listSuppressions();
  return apiData(rows, { total: rows.length });
}

export async function POST(request: Request) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "suppression:add" });
  if ("response" in access) {
    return access.response;
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = suppressionWriteSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the suppression fields.", fieldErrors(parsed.error.issues));
  }

  try {
    const row = await addSuppression(access.user, parsed.data, clientIp(request.headers));
    return apiData(row, {}, 201);
  } catch (error) {
    if (error instanceof SuppressionError) {
      return apiError(error.status, error.code, error.message);
    }
    throw error;
  }
}
