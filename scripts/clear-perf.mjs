import { config } from "dotenv";
import pg from "pg";

config({ path: ".env" });

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const result = await client.query(`DELETE FROM "Lead" WHERE email LIKE 'perf-%@perf.example'`);
console.log(`Removed ${result.rowCount ?? 0} performance leads.`);
await client.end();
