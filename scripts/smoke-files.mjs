import { chromium } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env" });

const email = process.env.BOOTSTRAP_ADMIN_EMAIL;
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
if (!email || !password) {
  throw new Error("Bootstrap admin credentials are not set.");
}

const stamp = Date.now();
const csv = [
  "First Name,Last Name,Company Name,Email ID,Industry,Website,Employee Count,Gaps & Findings,POC,Designation,POC LinkedIn,Company LinkedIn,Possible solutions,Template SR No.",
  `Ada,Lovelace,Smoke Co ${stamp},smoke-${stamp}@example.com,Software,https://smoke.example,51-200,notes,Ada Lovelace,Engineer,https://linkedin.com/in/smoke-${stamp},https://linkedin.com/company/smoke,solution,1`,
].join("\n");

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
await page.goto("http://127.0.0.1:3000/login");
await page.getByLabel("Email").fill(email);
await page.getByLabel("Password").fill(password);
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForURL((url) => url.pathname !== "/login", { timeout: 20_000 });

await page.goto("http://127.0.0.1:3000/import");
await page.locator('input[aria-label="Upload leads file"]').last().setInputFiles({
  name: `smoke-${stamp}.csv`,
  mimeType: "text/csv",
  buffer: Buffer.from(csv),
});
await page.getByRole("button", { name: "Continue to mapping" }).click();
await page.getByRole("button", { name: "Validate rows" }).click();
await page.getByRole("button", { name: "Commit import" }).click();
await page.getByText("Import complete.").waitFor({ timeout: 30_000 });

const leads = await page.evaluate(async (company) => {
  const response = await fetch(`/api/leads?q=${encodeURIComponent(company)}`);
  return response.json();
}, `Smoke Co ${stamp}`);
const leadId = leads.data[0]?.id;
if (!leadId) {
  throw new Error("Imported lead was not found.");
}

const exported = await page.evaluate(async (id) => {
  const response = await fetch("/api/exports", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ids: [id],
      format: "CSV",
      purpose: "Smoke export",
      columns: ["companyName", "email"],
    }),
  });
  return { status: response.status, payload: await response.json() };
}, leadId);
if (exported.status !== 201) {
  throw new Error(`Export failed: ${exported.status}`);
}

const download = await page.evaluate(async (id) => {
  const response = await fetch(`/api/exports/${id}/download`);
  return { status: response.status, text: await response.text() };
}, exported.payload.data.id);
if (download.status !== 200 || !download.text.includes(`smoke-${stamp}@example.com`)) {
  throw new Error("Export download did not contain the imported lead.");
}

console.log("Import and export file storage works.");
await browser.close();
