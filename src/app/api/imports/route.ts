import { apiData, apiError } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { createImportBatch, ImportFileError, ImportRuleError, listImportBatches } from "@/lib/imports/service";

export async function GET() {
  const access = await requireApiUser({ permission: "leads:read" });
  if ("response" in access) {
    return access.response;
  }

  const batches = await listImportBatches(access.user);
  return apiData(batches, { total: batches.length });
}

export async function POST(request: Request) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "leads:write" });
  if ("response" in access) {
    return access.response;
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return apiError(400, "invalid", "Choose a .xlsx or .csv file.");
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await createImportBatch(access.user, file.name, buffer, clientIp(request.headers));
    return apiData(result, {}, 201);
  } catch (error) {
    if (error instanceof ImportFileError || error instanceof ImportRuleError) {
      return apiError(error.status, error.code, error.message);
    }
    throw error;
  }
}
