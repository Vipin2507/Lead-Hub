import { chromium } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env" });

const email = process.env.BOOTSTRAP_ADMIN_EMAIL;
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
if (!email || !password) {
  throw new Error("Bootstrap admin credentials are not set.");
}

const stamp = Date.now();
const company = `Smoke Co ${stamp}`;
const leadEmail = `smoke-${stamp}@example.com`;
const csv = [
  "First Name,Last Name,Company Name,Email ID,Industry,Website,Employee Count,Gaps & Findings,POC,Designation,POC LinkedIn,Company LinkedIn,Possible solutions,Template SR No.",
  `Ada,Lovelace,${company},${leadEmail},Software,https://smoke.example,51-200,notes,Ada Lovelace,Engineer,https://linkedin.com/in/smoke-${stamp},https://linkedin.com/company/smoke,solution,1`,
].join("\n");

const mapping = {
  "First Name": "firstName",
  "Last Name": "lastName",
  "Company Name": "companyName",
  "Email ID": "email",
  Industry: "industry",
  Website: "website",
  "Employee Count": "employeeCountRaw",
  "Gaps & Findings": "gapsFindings",
  POC: "poc",
  Designation: "designation",
  "POC LinkedIn": "pocLinkedin",
  "Company LinkedIn": "companyLinkedin",
  "Possible solutions": "possibleSolutions",
  "Template SR No.": "templateSrNo",
};

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
await page.goto("http://127.0.0.1:3000/login");
await page.getByLabel("Email").fill(email);
await page.getByLabel("Password").fill(password);
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForURL((url) => url.pathname !== "/login", { timeout: 20_000 });

const uploaded = await page.evaluate(
  async ({ csvText, fileName }) => {
    const form = new FormData();
    form.set("file", new File([csvText], fileName, { type: "text/csv" }));
    const response = await fetch("/api/imports", { method: "POST", body: form });
    return { status: response.status, payload: await response.json() };
  },
  { csvText: csv, fileName: `smoke-${stamp}.csv` },
);
if (uploaded.status !== 201) {
  throw new Error(`Import upload failed: ${uploaded.status} ${JSON.stringify(uploaded.payload)}`);
}

const batchId = uploaded.payload.data.batch.id;
const mapped = await page.evaluate(
  async ({ id, columnMapping }) => {
    const response = await fetch(`/api/imports/${id}/mapping`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mapping: columnMapping }),
    });
    return { status: response.status, payload: await response.json() };
  },
  { id: batchId, columnMapping: mapping },
);
if (mapped.status !== 200) {
  throw new Error(`Import mapping failed: ${mapped.status} ${JSON.stringify(mapped.payload)}`);
}

const committed = await page.evaluate(async (id) => {
  const response = await fetch(`/api/imports/${id}/commit`, { method: "POST" });
  return { status: response.status, payload: await response.json() };
}, batchId);
if (committed.status !== 200) {
  throw new Error(`Import commit failed: ${committed.status} ${JSON.stringify(committed.payload)}`);
}

let status = committed.payload.data.batch.status;
for (let attempt = 0; attempt < 30 && status !== "COMPLETED" && status !== "FAILED"; attempt += 1) {
  await page.waitForTimeout(1000);
  const detail = await page.evaluate(async (id) => {
    const response = await fetch(`/api/imports/${id}`);
    return response.json();
  }, batchId);
  status = detail.data.batch.status;
}
if (status !== "COMPLETED") {
  throw new Error(`Import did not complete. Last status: ${status}`);
}

const leads = await page.evaluate(async (query) => {
  const response = await fetch(`/api/leads?q=${encodeURIComponent(query)}`);
  return response.json();
}, company);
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
if (exported.status !== 201 && exported.status !== 200) {
  throw new Error(`Export failed: ${exported.status} ${JSON.stringify(exported.payload)}`);
}

const exportId = exported.payload.data.id;
let exportStatus = exported.payload.data.status;
for (let attempt = 0; attempt < 30 && exportStatus !== "COMPLETED" && exportStatus !== "FAILED"; attempt += 1) {
  await page.waitForTimeout(1000);
  const detail = await page.evaluate(async (id) => {
    const response = await fetch(`/api/exports/${id}`);
    return response.json();
  }, exportId);
  exportStatus = detail.data.status;
}
if (exportStatus !== "COMPLETED") {
  throw new Error(`Export did not complete. Last status: ${exportStatus}`);
}

const download = await page.evaluate(async (id) => {
  const response = await fetch(`/api/exports/${id}/download`);
  return { status: response.status, text: await response.text() };
}, exportId);
if (download.status !== 200 || !download.text.includes(leadEmail)) {
  throw new Error("Export download did not contain the imported lead.");
}

console.log("Import and export file storage works.");
await browser.close();
