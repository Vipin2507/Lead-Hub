import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { createTemplate, listTemplates, TemplateError } from "@/lib/templates/service";
import { templateWriteSchema } from "@/lib/schemas/export";

export async function GET() {
  const access = await requireApiUser({ permission: "leads:read" });
  if ("response" in access) {
    return access.response;
  }

  const templates = await listTemplates(access.user.role !== "ADMIN");
  return apiData(templates, { total: templates.length });
}

export async function POST(request: Request) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "templates:manage" });
  if ("response" in access) {
    return access.response;
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = templateWriteSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the template fields.", fieldErrors(parsed.error.issues));
  }

  try {
    const template = await createTemplate(access.user, parsed.data, clientIp(request.headers));
    return apiData(template, {}, 201);
  } catch (error) {
    if (error instanceof TemplateError) {
      return apiError(error.status, error.code, error.message);
    }
    throw error;
  }
}
