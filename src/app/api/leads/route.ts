import { apiData, apiError, fieldErrors } from "@/lib/api";
import { assertSameOrigin, requireApiUser } from "@/lib/auth/api-auth";
import { clientIp } from "@/lib/auth/audit";
import { createLead, LeadRuleError, listLeads } from "@/lib/leads/service";
import { leadQuerySchema, leadWriteSchema } from "@/lib/schemas/lead";

export async function GET(request: Request) {
  const access = await requireApiUser({ permission: "leads:read" });
  if ("response" in access) {
    return access.response;
  }

  const url = new URL(request.url);
  const parsed = leadQuerySchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the lead query.", fieldErrors(parsed.error.issues));
  }

  try {
    const result = await listLeads(access.user, parsed.data);
    return apiData(result.leads, result.meta);
  } catch (error) {
    if (error instanceof LeadRuleError) {
      return apiError(error.status, error.code, error.message, error.fields);
    }
    throw error;
  }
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

  const body: unknown = await request.json().catch(() => null);
  const parsed = leadWriteSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "invalid", "Check the lead fields.", fieldErrors(parsed.error.issues));
  }

  try {
    const lead = await createLead(access.user, parsed.data, clientIp(request.headers));
    return apiData(lead, {}, 201);
  } catch (error) {
    if (error instanceof LeadRuleError) {
      return apiError(error.status, error.code, error.message, error.fields);
    }
    throw error;
  }
}
