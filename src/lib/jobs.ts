import { PgBoss } from "pg-boss";
import { databaseUrl } from "@/lib/database-url";

export const IMPORT_QUEUE = "lead-import";
export const EXPORT_QUEUE = "lead-export";

const globalForBoss = globalThis as typeof globalThis & {
  leadHubBoss?: Promise<PgBoss>;
};

export async function getBoss(): Promise<PgBoss> {
  if (!globalForBoss.leadHubBoss) {
    globalForBoss.leadHubBoss = (async () => {
      const boss = new PgBoss(databaseUrl());
      await boss.start();
      await boss.createQueue(IMPORT_QUEUE);
      await boss.createQueue(EXPORT_QUEUE);
      return boss;
    })();
  }

  return globalForBoss.leadHubBoss;
}

export async function enqueueImport(batchId: string): Promise<void> {
  const boss = await getBoss();
  await boss.send(IMPORT_QUEUE, { batchId });
}

export async function enqueueExport(exportId: string): Promise<void> {
  const boss = await getBoss();
  await boss.send(EXPORT_QUEUE, { exportId });
}
