import { requireApiUser } from "@/lib/auth/api-auth";
import { sampleTemplateBuffer } from "@/lib/imports/template";

export async function GET() {
  const access = await requireApiUser({ permission: "leads:read" });
  if ("response" in access) {
    return access.response;
  }

  const buffer = await sampleTemplateBuffer();
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": "attachment; filename=\"lead-template.xlsx\"",
    },
  });
}
