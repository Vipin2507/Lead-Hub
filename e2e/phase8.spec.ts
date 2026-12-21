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

test("acceptance covers login, import, filter, list, export, and reassignment", async ({ page, browser }) => {
  const admin = adminCredentials();
  const stamp = Date.now();
  const email = `phase8-${stamp}@example.com`;
  const company = `Phase 8 Co ${stamp}`;
  const executiveEmail = `phase8-exec-${stamp}@example.com`;

  await signIn(page, admin.email, admin.password);
  await expect(page.getByRole("heading", { name: "Lead operations" })).toBeVisible();

  const csv = [
    "First Name,Last Name,Company Name,Email ID,Industry,Website,Employee Count,Gaps & Findings,POC,Designation,POC LinkedIn,Company LinkedIn,Possible solutions,Template SR No.",
    `Ada,Lovelace,${company},${email},Software,https://phase8.example,51-200,notes,Ada Lovelace,Engineer,https://linkedin.com/in/phase8-${stamp},https://linkedin.com/company/phase8,solution,1`,
  ].join("\n");

  await page.goto("/import");
  await page.locator('input[aria-label="Upload leads file"]').last().setInputFiles({
    name: `phase8-${stamp}.csv`,
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await expect(page.getByRole("button", { name: "Continue to mapping" })).toBeVisible();
  await page.getByRole("button", { name: "Continue to mapping" }).click();
  await page.getByRole("button", { name: "Validate rows" }).click();
  await page.getByRole("button", { name: "Commit import" }).click();
  await expect(page.getByText("Import complete.")).toBeVisible({ timeout: 30_000 });

  await page.goto("/leads");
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

  await page.getByRole("button", { name: /Select all 1 matching/ }).click();
  await page.getByLabel("List name").fill(`Phase 8 list ${stamp}`);
  await page.getByRole("button", { name: "List from selection" }).click();
  await expect(page.getByRole("heading", { name: `Phase 8 list ${stamp}` })).toBeVisible();

  const leads = await api<{ data: { id: string }[] }>(page, `/api/leads?q=${encodeURIComponent(company)}`);
  const leadId = leads.body.data[0]?.id;
  expect(leadId).toBeTruthy();

  const exported = await api<{ data: { id: string } }>(page, "/api/exports", {
    method: "POST",
    body: {
      ids: [leadId],
      format: "CSV",
      purpose: `Phase 8 ${stamp}`,
      columns: ["companyName", "email"],
    },
  });
  expect(exported.status).toBe(201);

  const createdUser = await api<{ data: { id: string } }>(page, "/api/admin/users", {
    method: "POST",
    body: {
      name: `Phase 8 Exec ${stamp}`,
      email: executiveEmail,
      role: "EXECUTIVE",
      temporaryPassword: "TempPass1234",
    },
  });
  expect(createdUser.status).toBe(201);

  const reassigned = await api(page, `/api/leads/${leadId}`, {
    method: "PATCH",
    body: { ownerId: createdUser.body.data.id },
  });
  expect(reassigned.status).toBe(200);

  const executiveContext = await browser.newContext();
  const executivePage = await executiveContext.newPage();
  await signIn(executivePage, executiveEmail, "TempPass1234");
  await executivePage.getByLabel("Current password").fill("TempPass1234");
  await executivePage.getByLabel("New password", { exact: true }).fill("NextPass1234");
  await executivePage.getByLabel("Confirm new password").fill("NextPass1234");
  await executivePage.getByRole("button", { name: "Save password" }).click();
  await expect(executivePage.getByRole("heading", { name: "Lead operations" })).toBeVisible();
  const visible = await api<{ data: { lead: { email: string } } }>(executivePage, `/api/leads/${leadId}`);
  expect(visible.status).toBe(200);
  expect(visible.body.data.lead.email).toBe(email);
  await executiveContext.close();
});

test("reduced motion keeps dashboard transitions short", async ({ page }) => {
  const admin = adminCredentials();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page, admin.email, admin.password);
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Pipeline at a glance" })).toBeVisible();
  const duration = await page.getByTestId("page-enter").evaluate((element) => {
    return getComputedStyle(element).transitionDuration;
  });
  const milliseconds = duration.split(",").map((part) => {
    const value = Number.parseFloat(part);
    return part.includes("ms") ? value : value * 1000;
  });
  expect(Math.max(...milliseconds)).toBeLessThan(20);
});
