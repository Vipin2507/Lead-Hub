import { expect, test } from "@playwright/test";
import { adminCredentials, signIn } from "./helpers";

test("an import maps the sample headers and a re-upload creates no duplicates", async ({ page }) => {
  const admin = adminCredentials();
  const stamp = Date.now();
  const csv = [
    "First Name,Last Name,Company Name,Email ID,Industry,Website,Employee Count,Gaps & Findings,POC,Designation,POC LinkedIn,Company LinkedIn,Possible solutions,Template SR No.",
    `Ada,Lovelace,Phase 3 Co,ada-${stamp}@phase3.example,Software,https://phase3.example,51-200,notes,Ada Lovelace,Engineer,https://linkedin.com/in/ada-${stamp},https://linkedin.com/company/phase3,solution,1`,
  ].join("\n");

  await signIn(page, admin.email, admin.password);
  await expect(page.getByRole("heading", { name: "Lead operations" })).toBeVisible();
  await page.goto("/import");
  await expect(page.getByRole("heading", { name: "Import leads" })).toBeVisible();

  await page.locator('input[aria-label="Upload leads file"]').last().setInputFiles({
    name: `phase3-${stamp}.csv`,
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await expect(page.getByRole("button", { name: "Continue to mapping" })).toBeVisible();
  await page.getByRole("button", { name: "Continue to mapping" }).click();
  await expect(page.getByLabel("Map Email ID")).toHaveValue("email");
  await expect(page.getByLabel("Map Company Name")).toHaveValue("companyName");
  await page.getByRole("button", { name: "Validate rows" }).click();
  await expect(page.getByRole("button", { name: "Commit import" })).toBeVisible();
  await page.getByRole("button", { name: "Commit import" }).click();
  await expect(page.getByText("Import complete.")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Totals reconcile.")).toBeVisible();

  await page.goto("/leads");
  await expect(page.getByText(`ada-${stamp}@phase3.example`).first()).toBeVisible();

  await page.goto("/import");
  await expect(page.getByRole("heading", { name: "Import leads" })).toBeVisible();
  await page.locator('input[aria-label="Upload leads file"]').last().setInputFiles({
    name: `phase3-${stamp}.csv`,
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await expect(page.getByRole("button", { name: "Continue to mapping" })).toBeVisible();
  await expect(page.getByText("This file hash was uploaded before")).toBeVisible();
  await page.getByRole("button", { name: "Continue to mapping" }).click();
  await page.getByRole("button", { name: "Validate rows" }).click();
  await expect(page.getByText("DUPLICATE", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Commit import" }).click();
  await expect(page.getByText("Import complete.")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("skipped 1")).toBeVisible();
});
