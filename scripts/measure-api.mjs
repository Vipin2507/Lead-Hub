import { config } from "dotenv";
import { chromium } from "@playwright/test";

config({ path: ".env" });

const email = process.env.BOOTSTRAP_ADMIN_EMAIL;
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
const origin = process.env.AUTH_URL ?? "http://127.0.0.1:3000";
if (!email || !password) {
  throw new Error("BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD must be set.");
}

const industryFilter = encodeURIComponent(
  JSON.stringify({
    combinator: "AND",
    groups: [{ combinator: "AND", rules: [{ field: "industry", op: "is", value: "Software" }] }],
  }),
);
const statusFilter = encodeURIComponent(
  JSON.stringify({
    combinator: "AND",
    groups: [{ combinator: "AND", rules: [{ field: "status", op: "is", value: "NEW" }] }],
  }),
);

const paths = [
  { name: "list default", path: "/api/leads?page=1&pageSize=50" },
  { name: "search Soft", path: "/api/leads?page=1&pageSize=50&q=Soft" },
  { name: "industry Software", path: `/api/leads?page=1&pageSize=50&filter=${industryFilter}` },
  { name: "status NEW", path: `/api/leads?page=1&pageSize=50&filter=${statusFilter}` },
];

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[index] ?? 0;
}

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
await page.goto(`${origin}/login`);
await page.getByLabel("Email").fill(email);
await page.getByLabel("Password").fill(password);
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForURL((url) => url.pathname !== "/login", { timeout: 20_000 });

for (const query of paths) {
  const samples = [];
  let total = 0;
  for (let i = 0; i < 20; i += 1) {
    const started = performance.now();
    const result = await page.evaluate(async (path) => {
      const response = await fetch(path);
      const body = await response.json();
      return { status: response.status, total: body.meta?.total ?? 0 };
    }, query.path);
    samples.push(performance.now() - started);
    if (result.status !== 200) {
      throw new Error(`${query.name} returned ${result.status}`);
    }
    total = result.total;
  }
  console.log(
    `${query.name}: total ${total}, p95 ${percentile(samples, 95).toFixed(1)} ms, max ${Math.max(...samples).toFixed(1)} ms`,
  );
}

await browser.close();
