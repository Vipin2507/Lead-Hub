import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { deleteSavedView, SavedViewError, updateSavedView } from "@/lib/saved-views/service";
import { savedViewWriteSchema } from "@/lib/schemas/list";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "leads:read" });
  if ("response" in access) {
    return access.response;
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = savedViewWriteSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the saved view.", fieldErrors(parsed.error.issues));
  }

  const { id } = await context.params;
  try {
    const view = await updateSavedView(access.user, id, parsed.data);
    return apiData(view);
  } catch (error) {
    if (error instanceof SavedViewError) {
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

  const access = await requireApiUser({ permission: "leads:read" });
  if ("response" in access) {
    return access.response;
  }

  const { id } = await context.params;
  try {
    const result = await deleteSavedView(access.user, id);
    return apiData(result);
  } catch (error) {
    if (error instanceof SavedViewError) {
      return apiError(error.status, error.code, error.message);
    }
    throw error;
  }
}
