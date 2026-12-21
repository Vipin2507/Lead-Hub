import { rmSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "dotenv";
import pg from "pg";

config({ path: ".env" });

const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set.");
}
if (!email) {
  throw new Error("BOOTSTRAP_ADMIN_EMAIL is not set.");
}

const url = new URL(process.env.DATABASE_URL);
url.searchParams.delete("schema");

const client = new pg.Client({ connectionString: url.toString() });
await client.connect();

const admin = await client.query(`SELECT id FROM "User" WHERE email = $1`, [email]);
const adminId = admin.rows[0]?.id;
if (!adminId) {
  throw new Error("Bootstrap admin was not found.");
}

await client.query("BEGIN");
await client.query(`DELETE FROM "ExportItem"`);
await client.query(`DELETE FROM "Export"`);
await client.query(`DELETE FROM "ListMember"`);
await client.query(`DELETE FROM "List"`);
await client.query(`DELETE FROM "SavedView"`);
await client.query(`DELETE FROM "ImportRow"`);
await client.query(`UPDATE "Lead" SET "importBatchId" = NULL`);
await client.query(`DELETE FROM "ImportBatch"`);
await client.query(`DELETE FROM "LeadEvent"`);
await client.query(`DELETE FROM "DuplicateDismissal"`);
await client.query(`DELETE FROM "LeadMerge"`);
await client.query(`DELETE FROM "Lead"`);
await client.query(`DELETE FROM "Suppression"`);
await client.query(`DELETE FROM "Template"`);
await client.query(`DELETE FROM "AppSetting"`);
await client.query(`DELETE FROM "AuditLog"`);
await client.query(`DELETE FROM "Session"`);
await client.query(`DELETE FROM "User" WHERE id <> $1`, [adminId]);
await client.query(
  `UPDATE "User" SET "isActive" = true, "mustChangePassword" = false, "role" = 'ADMIN' WHERE id = $1`,
  [adminId],
);
const jobTables = await client.query(`
  SELECT tablename
  FROM pg_tables
  WHERE schemaname = 'pgboss' AND tablename IN ('job', 'archive', 'job_common')
`);
for (const table of jobTables.rows) {
  await client.query(`DELETE FROM pgboss."${table.tablename}"`);
}
await client.query("COMMIT");

const counts = await client.query(`
  SELECT
    (SELECT COUNT(*)::int FROM "User") AS users,
    (SELECT COUNT(*)::int FROM "Lead") AS leads,
    (SELECT COUNT(*)::int FROM "ImportBatch") AS imports,
    (SELECT COUNT(*)::int FROM "Export") AS exports
`);
await client.end();

rmSync(resolve(".data"), { recursive: true, force: true });
console.log(counts.rows[0]);
