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
      return { status: response.status, body: (await response.json()) as T };
    },
    { path, init },
  );
}

async function createExecutive(page: Page, name: string, email: string, password: string) {
  await page.goto("/admin");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Temporary password").fill(password);
  await page.getByRole("button", { name: "Create user" }).click();
  await expect(page.getByRole("link", { name })).toBeVisible();
}

async function signInAndChangePassword(page: Page, email: string, temporaryPassword: string, nextPassword: string) {
  await signIn(page, email, temporaryPassword);
  await expect(page).toHaveURL(/\/change-password/);
  await page.getByLabel("Current password").fill(temporaryPassword);
  await page.getByLabel("New password", { exact: true }).fill(nextPassword);
  await page.getByLabel("Confirm new password").fill(nextPassword);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("heading", { name: "Lead operations" })).toBeVisible();
}

test("dashboard, analytics, and audit load live metrics", async ({ page }) => {
  const admin = adminCredentials();
  await signIn(page, admin.email, admin.password);
  await expect(page.getByRole("heading", { name: "Lead operations" })).toBeVisible();

  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Pipeline at a glance" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Total" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recent activity" })).toBeVisible();

  await page.goto("/analytics");
  await expect(page.getByRole("heading", { name: "Charts and breakdowns" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Industry", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Per-executive comparison" })).toBeVisible();

  await page.goto("/admin/audit");
  await expect(page.getByRole("heading", { name: "Activity log" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Action" })).toBeVisible();
});

test("an executive sees only their own analytics and audit rows", async ({ browser }) => {
  const admin = adminCredentials();
  const stamp = Date.now();
  const password = "ExecPass1234";
  const emailA = `analytics-a-${stamp}@example.com`;
  const emailB = `analytics-b-${stamp}@example.com`;
  const industry = `Phase7-${stamp}`;

  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  await signIn(adminPage, admin.email, admin.password);
  await createExecutive(adminPage, `Analytics A ${stamp}`, emailA, "TempPass1234");
  await createExecutive(adminPage, `Analytics B ${stamp}`, emailB, "TempPass1234");
  await adminContext.close();

  const contextA = await browser.newContext();
  const pageA = await contextA.newPage();
  await signInAndChangePassword(pageA, emailA, "TempPass1234", password);
  const created = await api<{ data: { id: string } }>(pageA, "/api/leads", {
    method: "POST",
    body: {
      firstName: "Phase",
      lastName: "Seven",
      companyName: "Analytics Co",
      email: `phase7-${stamp}@example.com`,
      industry,
    },
  });
  expect(created.status).toBe(201);

  const summaryA = await api<{ data: { industry: { key: string }[]; executives?: unknown } }>(
    pageA,
    "/api/analytics/summary",
  );
  expect(summaryA.status).toBe(200);
  expect(summaryA.body.data.industry.some((row) => row.key === industry)).toBe(true);
  expect(summaryA.body.data.executives).toBeUndefined();

  const auditA = await api<{ data: { actorName: string }[] }>(pageA, "/api/admin/audit?pageSize=50");
  expect(auditA.status).toBe(200);
  expect(auditA.body.data.every((row) => row.actorName === `Analytics A ${stamp}` || row.actorName === "System")).toBe(
    true,
  );

  await pageA.goto("/admin/audit");
  await expect(pageA.getByRole("heading", { name: "Activity log" })).toBeVisible();
  await contextA.close();

  const contextB = await browser.newContext();
  const pageB = await contextB.newPage();
  await signInAndChangePassword(pageB, emailB, "TempPass1234", password);
  const summaryB = await api<{ data: { industry: { key: string }[] } }>(
    pageB,
    `/api/analytics/summary?ownerId=${encodeURIComponent("ignored")}`,
  );
  expect(summaryB.status).toBe(200);
  expect(summaryB.body.data.industry.some((row) => row.key === industry)).toBe(false);

  const lead = await api<{ error?: { code: string } }>(pageB, `/api/leads/${created.body.data.id}`);
  expect(lead.status).toBe(404);
  await contextB.close();
});
