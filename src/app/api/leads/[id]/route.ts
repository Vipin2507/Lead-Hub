import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { archiveLead, getLeadDetail, LeadRuleError, updateLead } from "@/lib/leads/service";
import { leadPatchSchema } from "@/lib/schemas/lead";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await requireApiUser({ permission: "leads:read" });
  if ("response" in access) {
    return access.response;
  }

  const { id } = await context.params;
  const detail = await getLeadDetail(access.user, id);
  if (!detail) {
    return apiError(404, "not_found", "That lead does not exist.");
  }
  return apiData(detail);
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "leads:write" });
  if ("response" in access) {
    return access.response;
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = leadPatchSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the lead fields.", fieldErrors(parsed.error.issues));
  }

  const { id } = await context.params;
  try {
    const lead = await updateLead(access.user, id, parsed.data, clientIp(request.headers));
    return apiData(lead);
  } catch (error) {
    if (error instanceof LeadRuleError) {
      return apiError(error.status, error.code, error.message, error.fields);
    }
    throw error;
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = assertSameOrigin(request);
  if (originError) {
    return originError;
  }

  const access = await requireApiUser({ permission: "leads:archive" });
  if ("response" in access) {
    return access.response;
  }

  const { id } = await context.params;
  try {
    const lead = await archiveLead(access.user, id, clientIp(request.headers));
    return apiData(lead);
  } catch (error) {
    if (error instanceof LeadRuleError) {
      return apiError(error.status, error.code, error.message, error.fields);
    }
    throw error;
  }
}
