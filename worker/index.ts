import { config } from "dotenv";
import { PgBoss } from "pg-boss";
import { databaseUrl } from "../src/lib/database-url";
import { processExport } from "../src/lib/exports/service";
import { processImportBatch } from "../src/lib/imports/commit";
import { EXPORT_QUEUE, IMPORT_QUEUE } from "../src/lib/jobs";

config({ path: ".env" });

async function main(): Promise<void> {
  let connectionString: string;
  try {
    connectionString = databaseUrl();
  } catch {
    console.error("DATABASE_URL is not set. The worker cannot start.");
    process.exit(1);
  }

  const boss = new PgBoss(connectionString);

  boss.on("error", (error: Error) => {
    console.error(error);
  });

  await boss.start();
  await boss.createQueue(IMPORT_QUEUE);
  await boss.createQueue(EXPORT_QUEUE);
  await boss.work<{ batchId: string }>(IMPORT_QUEUE, async (jobs) => {
    for (const job of jobs) {
      await processImportBatch(job.data.batchId);
    }
  });
  await boss.work<{ exportId: string }>(EXPORT_QUEUE, async (jobs) => {
    for (const job of jobs) {
      await processExport(job.data.exportId);
    }
  });

  console.log("Optivexa Lead Hub worker is listening for import and export jobs.");

  async function shutdown(): Promise<void> {
    await boss.stop();
    process.exit(0);
  }

  process.on("SIGINT", () => {
    void shutdown();
  });
  process.on("SIGTERM", () => {
    void shutdown();
  });
}

void main();
