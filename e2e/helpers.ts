import type { Page } from "@playwright/test";

export function adminCredentials() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL;
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error("BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD must be set for end-to-end tests.");
  }
  return { email, password };
}

export async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await Promise.race([
    page.waitForURL((url) => url.pathname !== "/login", { timeout: 20_000 }),
    page.locator("p[role='alert']").waitFor({ timeout: 20_000 }),
  ]);
}
