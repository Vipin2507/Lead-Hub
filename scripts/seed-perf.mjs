import { config } from "dotenv";
import pg from "pg";

config({ path: ".env" });

const target = Number(process.argv[2] ?? "200000");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

const owner = await client.query(`SELECT id FROM "User" WHERE role = 'ADMIN' ORDER BY "createdAt" ASC LIMIT 1`);
const ownerId = owner.rows[0]?.id;
if (!ownerId) {
  throw new Error("No admin user found.");
}

const current = await client.query(`SELECT COUNT(*)::int AS n FROM "Lead" WHERE "archivedAt" IS NULL`);
const existing = current.rows[0]?.n ?? 0;
const needed = Math.max(0, target - existing);
console.log(`Active leads: ${existing}. Inserting ${needed}.`);

const batchSize = 2000;
for (let offset = 0; offset < needed; offset += batchSize) {
  const size = Math.min(batchSize, needed - offset);
  const values = [];
  const params = [];
  for (let i = 0; i < size; i += 1) {
    const n = offset + i;
    const base = params.length;
    values.push(
      `($${base + 1}, NOW(), NOW(), $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, 'NEW', 0, 0)`,
    );
    params.push(
      `perf_${n}_${Date.now()}`,
      `Perf Co ${n}`,
      `perf-${n}-${Date.now()}@perf.example`,
      ownerId,
      `perf-${n}-${Date.now()}@perf.example`,
      `perf co ${n}`,
    );
  }
  await client.query(
    `INSERT INTO "Lead" (id, "createdAt", "updatedAt", "companyName", email, "ownerId", "normalizedEmail", "normalizedCompany", status, "timesExported", "timesContacted")
     VALUES ${values.join(",")}`,
    params,
  );
}

await client.query(`ANALYZE "Lead"`);
const after = await client.query(`SELECT COUNT(*)::int AS n FROM "Lead" WHERE "archivedAt" IS NULL`);
console.log(`Active leads now: ${after.rows[0]?.n ?? 0}`);
await client.end();
