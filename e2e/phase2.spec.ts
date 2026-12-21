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
  const created = await api(page, "/api/admin/users", {
    method: "POST",
    body: { name, email, role: "EXECUTIVE", temporaryPassword: password },
  });
  expect(created.status).toBe(201);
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

test("an executive cannot read another executive's lead", async ({ browser }) => {
  const admin = adminCredentials();
  const stamp = Date.now();
  const password = "ExecPass1234";
  const emailA = `lead-a-${stamp}@example.com`;
  const emailB = `lead-b-${stamp}@example.com`;
  const leadEmail = `owned-a-${stamp}@example.com`;

  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  await signIn(adminPage, admin.email, admin.password);
  await expect(adminPage.getByRole("heading", { name: "Lead operations" })).toBeVisible();
  await createExecutive(adminPage, `Lead A ${stamp}`, emailA, "TempPass1234");
  await createExecutive(adminPage, `Lead B ${stamp}`, emailB, "TempPass1234");
  await adminContext.close();

  const contextA = await browser.newContext();
  const pageA = await contextA.newPage();
  await signInAndChangePassword(pageA, emailA, "TempPass1234", password);
  await pageA.goto("/leads/new");
  await pageA.getByLabel("Company name").fill("Alpha Works");
  await pageA.getByLabel("Email", { exact: true }).fill(leadEmail);
  await pageA.getByRole("button", { name: "Create lead" }).click();
  await expect(pageA.getByRole("heading", { name: "Alpha Works" })).toBeVisible();
  const leadUrl = pageA.url();
  const leadId = leadUrl.split("/").pop();
  expect(leadId).toBeTruthy();
  await contextA.close();

  const contextB = await browser.newContext();
  const pageB = await contextB.newPage();
  await signInAndChangePassword(pageB, emailB, "TempPass1234", password);
  await pageB.goto("/leads");
  await expect(pageB.getByRole("heading", { name: "Lead table" })).toBeVisible();
  await expect(pageB.getByText(leadEmail)).toHaveCount(0);

  const hidden = await api<{ error?: { code: string } }>(pageB, `/api/leads/${leadId}`);
  expect(hidden.status).toBe(404);

  await pageB.goto(`/leads/${leadId}`);
  await expect(pageB.getByRole("heading", { name: "Lead not found" })).toBeVisible();
  await expect(pageB.getByText(leadEmail)).toHaveCount(0);
  await contextB.close();
});
