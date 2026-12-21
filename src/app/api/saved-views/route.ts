import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { createSavedView, listSavedViews } from "@/lib/saved-views/service";
import { savedViewWriteSchema } from "@/lib/schemas/list";

export async function GET() {
  const access = await requireApiUser({ permission: "leads:read" });
  if ("response" in access) {
    return access.response;
  }

  const views = await listSavedViews(access.user);
  return apiData(views, { total: views.length });
}

export async function POST(request: Request) {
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

  const view = await createSavedView(access.user, parsed.data);
  return apiData(view, {}, 201);
}
