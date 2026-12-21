import { apiData, apiError, fieldErrors } from "@/lib/api";
import { requireApiUser } from "@/lib/auth/api-auth";
import { getAnalyticsTimeseries } from "@/lib/analytics/service";
import { analyticsQuerySchema } from "@/lib/schemas/analytics";

export async function GET(request: Request) {
  const access = await requireApiUser({ permission: "leads:read" });
  if ("response" in access) {
    return access.response;
  }

  const url = new URL(request.url);
  const parsed = analyticsQuerySchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the analytics query.", fieldErrors(parsed.error.issues));
  }

  const series = await getAnalyticsTimeseries(access.user, parsed.data);
  return apiData(series);
}
