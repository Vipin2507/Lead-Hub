import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { deleteTemplate, TemplateError, updateTemplate } from "@/lib/templates/service";
import { templatePatchSchema } from "@/lib/schemas/export";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "templates:manage" });
  if ("response" in access) {
    return access.response;
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = templatePatchSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the template fields.", fieldErrors(parsed.error.issues));
  }

  const { id } = await context.params;
  try {
    const template = await updateTemplate(access.user, id, parsed.data, clientIp(request.headers));
    return apiData(template);
  } catch (error) {
    if (error instanceof TemplateError) {
      return apiError(error.status, error.code, error.message);
    }
    throw error;
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "templates:manage" });
  if ("response" in access) {
    return access.response;
  }

  const { id } = await context.params;
  try {
    const result = await deleteTemplate(access.user, id, clientIp(request.headers));
    return apiData(result);
  } catch (error) {
    if (error instanceof TemplateError) {
      return apiError(error.status, error.code, error.message);
    }
    throw error;
  }
}
