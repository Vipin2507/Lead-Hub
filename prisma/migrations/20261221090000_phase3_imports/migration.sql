-- AlterTable
ALTER TABLE "ImportBatch" ADD COLUMN     "defaultDuplicateAction" TEXT NOT NULL DEFAULT 'skip',
ADD COLUMN     "errorMessage" TEXT,
ADD COLUMN     "headerRow" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "processedRows" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "storedPath" TEXT;

-- CreateTable
CREATE TABLE "ImportRow" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "batchId" TEXT NOT NULL,
    "rowNumber" INTEGER NOT NULL,
    "rawData" JSONB NOT NULL,
    "mappedData" JSONB,
    "outcome" TEXT,
    "errors" JSONB,
    "warnings" JSONB,
    "matchedLeadId" TEXT,
    "duplicateAction" TEXT,
    "previousData" JSONB,

    CONSTRAINT "ImportRow_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ImportRow_batchId_outcome_idx" ON "ImportRow"("batchId", "outcome");

-- CreateIndex
CREATE INDEX "ImportRow_matchedLeadId_idx" ON "ImportRow"("matchedLeadId");

-- CreateIndex
CREATE UNIQUE INDEX "ImportRow_batchId_rowNumber_key" ON "ImportRow"("batchId", "rowNumber");

-- CreateIndex
CREATE INDEX "ImportBatch_status_idx" ON "ImportBatch"("status");

-- AddForeignKey
ALTER TABLE "ImportRow" ADD CONSTRAINT "ImportRow_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ImportBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportRow" ADD CONSTRAINT "ImportRow_matchedLeadId_fkey" FOREIGN KEY ("matchedLeadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;
