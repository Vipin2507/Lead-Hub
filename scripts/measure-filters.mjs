import { config } from "dotenv";
import pg from "pg";

config({ path: ".env" });

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

const queries = [
  {
    name: "status NEW",
    sql: `SELECT id FROM "Lead" WHERE "archivedAt" IS NULL AND status = 'NEW' ORDER BY "updatedAt" DESC LIMIT 50`,
  },
  {
    name: "industry Software",
    sql: `SELECT id FROM "Lead" WHERE "archivedAt" IS NULL AND industry ILIKE 'Software' ORDER BY "updatedAt" DESC LIMIT 50`,
  },
  {
    name: "company contains",
    sql: `SELECT id FROM "Lead" WHERE "archivedAt" IS NULL AND "companyName" ILIKE '%Soft%' ORDER BY "updatedAt" DESC LIMIT 50`,
  },
  {
    name: "count active",
    sql: `SELECT COUNT(*) FROM "Lead" WHERE "archivedAt" IS NULL`,
  },
];

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[index] ?? 0;
}

const count = await client.query(`SELECT COUNT(*)::int AS n FROM "Lead" WHERE "archivedAt" IS NULL`);
console.log(`Active leads: ${count.rows[0]?.n ?? 0}`);

for (const query of queries) {
  const samples = [];
  for (let i = 0; i < 20; i += 1) {
    const started = performance.now();
    await client.query(query.sql);
    samples.push(performance.now() - started);
  }
  console.log(
    `${query.name}: p95 ${percentile(samples, 95).toFixed(1)} ms, max ${Math.max(...samples).toFixed(1)} ms`,
  );
}

await client.end();
