import { apiData, apiError } from "@/lib/api";
import { requireApiUser } from "@/lib/auth/api-auth";
import { getExport } from "@/lib/exports/service";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await requireApiUser({ permission: "exports:read" });
  if ("response" in access) {
    return access.response;
  }

  const { id } = await context.params;
  const record = await getExport(access.user, id);
  if (!record) {
    return apiError(404, "not_found", "That export does not exist.");
  }
  return apiData(record);
}
