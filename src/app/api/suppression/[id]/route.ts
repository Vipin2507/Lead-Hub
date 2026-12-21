import { apiData, apiError } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { removeSuppression, SuppressionError } from "@/lib/suppression/service";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "suppression:remove" });
  if ("response" in access) {
    return access.response;
  }

  const { id } = await context.params;
  try {
    const result = await removeSuppression(access.user, id, clientIp(request.headers));
    return apiData(result);
  } catch (error) {
    if (error instanceof SuppressionError) {
      return apiError(error.status, error.code, error.message);
    }
    throw error;
  }
}
