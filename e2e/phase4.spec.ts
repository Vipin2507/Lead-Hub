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

test("filters, saved views, and lists stay scoped to the signed-in user", async ({ page, browser }) => {
  const admin = adminCredentials();
  const stamp = Date.now();
  const company = `Phase4 Co ${stamp}`;
  const email = `phase4-${stamp}@example.com`;

  await signIn(page, admin.email, admin.password);
  await expect(page.getByRole("heading", { name: "Lead operations" })).toBeVisible();

  const created = await api<{ data: { id: string } }>(page, "/api/leads", {
    method: "POST",
    body: { companyName: company, email, industry: "Software" },
  });
  expect(created.status).toBe(201);

  await page.goto("/leads");
  await expect(page.getByRole("heading", { name: "Lead table" })).toBeVisible();
  await page.getByLabel("Search leads").fill(company);
  await expect(page).toHaveURL(/[?&]q=/);
  await expect(page.getByText(email).first()).toBeVisible();
  await expect(page.getByText("1 lead", { exact: true })).toBeVisible();

  await page.getByLabel("Filter field").selectOption("industry");
  await page.getByLabel("Filter operator").selectOption("is");
  await page.getByLabel("Filter value").fill("Software");
  await page.getByRole("button", { name: "Add filter" }).click();
  await expect(page).toHaveURL(/[?&]q=/);
  await expect(page).toHaveURL(/[?&]filter=/);
  await expect(page.getByText(email).first()).toBeVisible();
  await expect(page.getByText("1 lead", { exact: true })).toBeVisible();

  await page.getByLabel("View name").fill(`Phase 4 view ${stamp}`);
  await page.getByRole("button", { name: "Save view" }).click();
  await expect(page.getByLabel("Saved views")).toContainText(`Phase 4 view ${stamp}`);

  await page.getByRole("button", { name: /Select all 1 matching/ }).click();
  await expect(page.getByText("1 selected", { exact: true })).toBeVisible();
  await page.getByLabel("List name").fill(`Phase 4 list ${stamp}`);
  await page.getByRole("button", { name: "List from selection" }).click();
  await expect(page.getByRole("heading", { name: `Phase 4 list ${stamp}` })).toBeVisible();
  await expect(page.getByText("1 unused")).toBeVisible();

  const executiveEmail = `phase4-exec-${stamp}@example.com`;
  const user = await api(page, "/api/admin/users", {
    method: "POST",
    body: {
      name: `Phase 4 Exec ${stamp}`,
      email: executiveEmail,
      role: "EXECUTIVE",
      temporaryPassword: "TempPass1234",
    },
  });
  expect(user.status).toBe(201);

  const listUrl = page.url();
  const listId = listUrl.split("/").pop();
  expect(listId).toBeTruthy();

  const executiveContext = await browser.newContext();
  const executivePage = await executiveContext.newPage();
  await signIn(executivePage, executiveEmail, "TempPass1234");
  await executivePage.getByLabel("Current password").fill("TempPass1234");
  await executivePage.getByLabel("New password", { exact: true }).fill("NextPass1234");
  await executivePage.getByLabel("Confirm new password").fill("NextPass1234");
  await executivePage.getByRole("button", { name: "Save password" }).click();
  await expect(executivePage.getByRole("heading", { name: "Lead operations" })).toBeVisible();

  const hiddenList = await api<{ error?: { code: string } }>(executivePage, `/api/lists/${listId}`);
  expect(hiddenList.status).toBe(404);
  await executivePage.goto(`/lists/${listId}`);
  await expect(executivePage.getByRole("heading", { name: "List not found" })).toBeVisible();
  await executiveContext.close();
});
