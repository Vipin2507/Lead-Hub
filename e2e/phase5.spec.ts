import { expect, test, type Page } from "@playwright/test";
import { adminCredentials, signIn } from "./helpers";

async function api<T>(page: Page, path: string, init?: { method?: string; body?: unknown }): Promise<{ status: number; body: T }> {
  return page.evaluate(
    async ({ path, init }) => {
      const response = await fetch(path, {
        method: init?.method ?? "GET",
        headers: init?.body ? { "Content-Type": "application/json" } : undefined,
        body: init?.body ? JSON.stringify(init.body) : undefined,
      });
      const contentType = response.headers.get("content-type") ?? "";
      if (contentType.includes("application/json")) {
        return { status: response.status, body: (await response.json()) as T };
      }
      return { status: response.status, body: (await response.text()) as T };
    },
    { path, init },
  );
}

test("an export records usage, escapes formulas, and respects cooldown and suppression", async ({ page }) => {
  const admin = adminCredentials();
  const stamp = Date.now();
  const email = `phase5-${stamp}@example.com`;
  const bounced = `bounce-${stamp}@example.com`;

  await signIn(page, admin.email, admin.password);
  await expect(page.getByRole("heading", { name: "Lead operations" })).toBeVisible();

  const created = await api<{ data: { id: string } }>(page, "/api/leads", {
    method: "POST",
    body: { companyName: "=1+1", email },
  });
  expect(created.status).toBe(201);

  const preview = await api<{ data: { eligible: number; total: number } }>(page, "/api/exports/preview", {
    method: "POST",
    body: { ids: [created.body.data.id] },
  });
  expect(preview.status).toBe(200);
  expect(preview.body.data.total).toBe(1);
  expect(preview.body.data.eligible).toBe(1);

  const exported = await api<{ data: { id: string; rowCount: number; purpose: string } }>(page, "/api/exports", {
    method: "POST",
    body: {
      ids: [created.body.data.id],
      purpose: `Phase 5 campaign ${stamp}`,
      format: "CSV",
      columns: ["companyName", "email"],
    },
  });
  expect(exported.status).toBe(201);
  expect(exported.body.data.rowCount).toBe(1);

  const afterExport = await api<{ data: { lead: { timesExported: number; timesContacted: number } } }>(
    page,
    `/api/leads/${created.body.data.id}`,
  );
  expect(afterExport.body.data.lead.timesExported).toBe(1);
  expect(afterExport.body.data.lead.timesContacted).toBe(0);

  const file = await api<string>(page, `/api/exports/${exported.body.data.id}/download`);
  expect(file.status).toBe(200);
  expect(file.body).toContain("'=1+1");
  expect(file.body).not.toMatch(/(^|,)=1\+1/m);

  const again = await api<{ data: { eligible: number; cooldown: number } }>(page, "/api/exports/preview", {
    method: "POST",
    body: { ids: [created.body.data.id] },
  });
  expect(again.body.data.cooldown).toBe(1);
  expect(again.body.data.eligible).toBe(0);

  const blocked = await api<{ error?: { message: string } }>(page, "/api/exports", {
    method: "POST",
    body: {
      ids: [created.body.data.id],
      purpose: `Phase 5 retry ${stamp}`,
      format: "CSV",
      columns: ["email"],
    },
  });
  expect(blocked.status).toBe(400);

  const bounceLead = await api<{ data: { id: string } }>(page, "/api/leads", {
    method: "POST",
    body: { companyName: `Bounce Co ${stamp}`, email: bounced },
  });
  expect(bounceLead.status).toBe(201);
  const imported = await api<{ data: { matched: number } }>(page, "/api/leads/status-import", {
    method: "POST",
    body: { emails: [bounced], status: "BOUNCED" },
  });
  expect(imported.body.data.matched).toBe(1);

  const suppressed = await api<{ data: { suppressed: number; eligible: number } }>(page, "/api/exports/preview", {
    method: "POST",
    body: { ids: [bounceLead.body.data.id] },
  });
  expect(suppressed.body.data.suppressed).toBe(1);
  expect(suppressed.body.data.eligible).toBe(0);

  const raceLead = await api<{ data: { id: string } }>(page, "/api/leads", {
    method: "POST",
    body: { companyName: `Race Co ${stamp}`, email: `race-${stamp}@example.com` },
  });
  expect(raceLead.status).toBe(201);
  const raced = await page.evaluate(async (leadId) => {
    const body = {
      ids: [leadId],
      purpose: "Race export",
      format: "CSV",
      columns: ["email"],
    };
    const [first, second] = await Promise.all([
      fetch("/api/exports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
      fetch("/api/exports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    ]);
    return [first.status, second.status].sort();
  }, raceLead.body.data.id);
  expect(raced).toEqual([201, 400]);

  await page.goto("/exports");
  await expect(page.getByRole("heading", { name: "Export history" })).toBeVisible();
  const campaign = page.locator("article").filter({ hasText: `Phase 5 campaign ${stamp}` });
  await expect(campaign).toBeVisible();
  await campaign.getByRole("button", { name: "Show leads" }).click();
  await expect(campaign.getByText(email)).toBeVisible();
});
