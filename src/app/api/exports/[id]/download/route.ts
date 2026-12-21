import { apiError } from "@/lib/api";
import { requireApiUser } from "@/lib/auth/api-auth";
import { ExportRuleError, readExportFile } from "@/lib/exports/service";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await requireApiUser({ permission: "exports:read" });
  if ("response" in access) {
    return access.response;
  }

  const { id } = await context.params;
  try {
    const file = await readExportFile(access.user, id);
    return new Response(new Uint8Array(file.buffer), {
      headers: {
        "Content-Type": file.contentType,
        "Content-Disposition": `attachment; filename="${file.fileName}"`,
      },
    });
  } catch (error) {
    if (error instanceof ExportRuleError) {
      return apiError(error.status, error.code, error.message);
    }
    throw error;
  }
}
