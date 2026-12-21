import { expect, test } from "@playwright/test";
import { adminCredentials, signIn } from "./helpers";

test("signed-out visits go to sign in", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("a wrong password is rejected", async ({ page }, testInfo) => {
  await signIn(page, `wrong-${testInfo.project.name}-${Date.now()}@example.com`, "definitely-wrong-password");
  await expect(page.locator("p[role='alert']")).toHaveText("Email or password is incorrect.");
});

test("login is rate limited after repeated failures", async ({ page }, testInfo) => {
  const email = `rate-${testInfo.project.name}-${Date.now()}@example.com`;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await signIn(page, email, "wrong-password-value");
    await expect(page.locator("p[role='alert']")).toHaveText("Email or password is incorrect.");
  }
  await signIn(page, email, "wrong-password-value");
  await expect(page.locator("p[role='alert']")).toHaveText("Too many attempts. Try again in 15 minutes.");
});

test("an admin can create an executive who must change password", async ({ page, browser }, testInfo) => {
  const admin = adminCredentials();
  const stamp = `${testInfo.project.name}-${Date.now()}`;
  const name = `Executive ${stamp}`;
  const email = `exec-${stamp}@example.com`;
  const temporaryPassword = "TempPass1234";
  const nextPassword = "NextPass1234";

  await signIn(page, admin.email, admin.password);
  await expect(page.getByRole("heading", { name: "Lead operations" })).toBeVisible();
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Team" })).toBeVisible();
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Temporary password").fill(temporaryPassword);
  await page.getByRole("button", { name: "Create user" }).click();
  await expect(page.getByRole("link", { name })).toBeVisible();

  const executiveContext = await browser.newContext();
  const executivePage = await executiveContext.newPage();
  await signIn(executivePage, email, temporaryPassword);
  await expect(executivePage).toHaveURL(/\/change-password/);
  await executivePage.getByLabel("Current password").fill(temporaryPassword);
  await executivePage.getByLabel("New password", { exact: true }).fill(nextPassword);
  await executivePage.getByLabel("Confirm new password").fill(nextPassword);
  await executivePage.getByRole("button", { name: "Save password" }).click();
  await expect(executivePage.getByRole("heading", { name: "Lead operations" })).toBeVisible();

  await executivePage.goto("/admin");
  await expect(executivePage.getByRole("heading", { name: "You do not have access" })).toBeVisible();

  const forbidden = await executivePage.request.get("/api/admin/users");
  expect(forbidden.status()).toBe(403);

  await page.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await page.getByRole("button", { name: "Deactivate" }).click();
  await page.getByRole("button", { name: "Deactivate" }).click();
  await expect(page.getByRole("button", { name: "Reactivate" })).toBeVisible();

  await executivePage.goto("/");
  await expect(executivePage).toHaveURL(/\/login/);
  await executiveContext.close();
});
