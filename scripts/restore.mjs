import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { config } from "dotenv";

config({ path: ".env" });

const databaseUrl = process.env.RESTORE_DATABASE_URL ?? process.env.DATABASE_URL;
const file = process.argv[2];
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set.");
}
if (!file) {
  throw new Error("Pass the dump file path.");
}

function dumpUrl(raw) {
  const url = new URL(raw);
  url.searchParams.delete("schema");
  return url.toString();
}

const restore = process.env.PG_RESTORE ?? "pg_restore";
const result = spawnSync(
  restore,
  ["--clean", "--if-exists", "--no-owner", "--dbname", dumpUrl(databaseUrl), resolve(file)],
  { stdio: "inherit", shell: process.platform === "win32" },
);

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}
