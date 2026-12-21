import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "dotenv";

config({ path: ".env" });

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set.");
}

function dumpUrl(raw) {
  const url = new URL(raw);
  url.searchParams.delete("schema");
  return url.toString();
}

const stamp = new Date().toISOString().replaceAll(":", "").replaceAll(".", "");
const folder = resolve("backups");
mkdirSync(folder, { recursive: true });
const file = resolve(folder, `leadhub-${stamp}.dump`);
const dump = process.env.PG_DUMP ?? "pg_dump";

const result = spawnSync(dump, ["--format=custom", "--file", file, dumpUrl(databaseUrl)], {
  stdio: "inherit",
  shell: process.platform === "win32",
});

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

console.log(file);
