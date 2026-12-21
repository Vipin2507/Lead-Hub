import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "dotenv";
import pg from "pg";

config({ path: ".env" });

const sourceUrl = process.env.DATABASE_URL;
if (!sourceUrl) {
  throw new Error("DATABASE_URL is not set.");
}

function pgUrl(raw, database) {
  const url = new URL(raw);
  url.searchParams.delete("schema");
  if (database) {
    url.pathname = `/${database}`;
  }
  return url.toString();
}

const restoreUrl = pgUrl(sourceUrl, "leadhub_restore");
const adminUrl = pgUrl(sourceUrl, "postgres");

const admin = new pg.Client({ connectionString: adminUrl.toString() });
await admin.connect();
await admin.query("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'leadhub_restore' AND pid <> pg_backend_pid()");
await admin.query("DROP DATABASE IF EXISTS leadhub_restore");
await admin.query("CREATE DATABASE leadhub_restore");
await admin.end();

const dumpDir = resolve("backups");
const dumps = readdirSync(dumpDir)
  .filter((name) => name.endsWith(".dump"))
  .sort();
const latest = dumps.at(-1);
if (!latest) {
  throw new Error("No dump file found. Run npm run db:backup first.");
}

const restore = spawnSync(
  process.execPath,
  [resolve("scripts/restore.mjs"), resolve(dumpDir, latest)],
  {
    stdio: "inherit",
    env: { ...process.env, RESTORE_DATABASE_URL: restoreUrl },
  },
);
if (restore.status !== 0) {
  process.exit(restore.status ?? 1);
}

async function counts(url) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  const leads = await client.query(`SELECT COUNT(*)::int AS n FROM "Lead"`);
  const users = await client.query(`SELECT COUNT(*)::int AS n FROM "User"`);
  await client.end();
  return { leads: leads.rows[0]?.n ?? 0, users: users.rows[0]?.n ?? 0 };
}

const original = await counts(pgUrl(sourceUrl));
const restored = await counts(restoreUrl);
console.log(`source leads ${original.leads}, users ${original.users}`);
console.log(`restore leads ${restored.leads}, users ${restored.users}`);
if (original.leads !== restored.leads || original.users !== restored.users) {
  throw new Error("Restore counts do not match the source database.");
}

const cleanup = new pg.Client({ connectionString: adminUrl.toString() });
await cleanup.connect();
await cleanup.query("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'leadhub_restore' AND pid <> pg_backend_pid()");
await cleanup.query("DROP DATABASE IF EXISTS leadhub_restore");
await cleanup.end();
console.log("Restore test passed.");
