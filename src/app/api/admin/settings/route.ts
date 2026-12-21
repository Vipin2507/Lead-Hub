import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { getSettings, SettingsError, updateCooldownDays } from "@/lib/settings/service";
import { settingsPatchSchema } from "@/lib/schemas/export";

export async function GET() {
  const access = await requireApiUser({ permission: "exports:read" });
  if ("response" in access) {
    return access.response;
  }

  return apiData(await getSettings());
}

export async function PATCH(request: Request) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "settings:manage" });
  if ("response" in access) {
    return access.response;
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = settingsPatchSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the settings.", fieldErrors(parsed.error.issues));
  }

  try {
    const settings = await updateCooldownDays(access.user, parsed.data.exportCooldownDays, clientIp(request.headers));
    return apiData(settings);
  } catch (error) {
    if (error instanceof SettingsError) {
      return apiError(error.status, error.code, error.message);
    }
    throw error;
  }
}
