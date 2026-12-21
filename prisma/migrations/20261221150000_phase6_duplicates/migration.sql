-- CreateTable
CREATE TABLE "DuplicateDismissal" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "leadLowId" TEXT NOT NULL,
    "leadHighId" TEXT NOT NULL,
    "decidedById" TEXT NOT NULL,

    CONSTRAINT "DuplicateDismissal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeadMerge" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "survivingLeadId" TEXT NOT NULL,
    "mergedLeadId" TEXT NOT NULL,
    "mergedById" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,

    CONSTRAINT "LeadMerge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DuplicateDismissal_leadLowId_leadHighId_key" ON "DuplicateDismissal"("leadLowId", "leadHighId");

-- CreateIndex
CREATE INDEX "DuplicateDismissal_decidedById_idx" ON "DuplicateDismissal"("decidedById");

-- CreateIndex
CREATE INDEX "LeadMerge_survivingLeadId_idx" ON "LeadMerge"("survivingLeadId");

-- CreateIndex
CREATE INDEX "LeadMerge_mergedLeadId_idx" ON "LeadMerge"("mergedLeadId");

-- CreateIndex
CREATE INDEX "LeadMerge_mergedById_idx" ON "LeadMerge"("mergedById");

-- CreateIndex
CREATE INDEX "LeadMerge_createdAt_idx" ON "LeadMerge"("createdAt");

-- CreateIndex
CREATE INDEX "Lead_normalizedCompany_trgm_idx" ON "Lead" USING gin ("normalizedCompany" gin_trgm_ops);

-- AddForeignKey
ALTER TABLE "DuplicateDismissal" ADD CONSTRAINT "DuplicateDismissal_leadLowId_fkey" FOREIGN KEY ("leadLowId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DuplicateDismissal" ADD CONSTRAINT "DuplicateDismissal_leadHighId_fkey" FOREIGN KEY ("leadHighId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DuplicateDismissal" ADD CONSTRAINT "DuplicateDismissal_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadMerge" ADD CONSTRAINT "LeadMerge_survivingLeadId_fkey" FOREIGN KEY ("survivingLeadId") REFERENCES "Lead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadMerge" ADD CONSTRAINT "LeadMerge_mergedLeadId_fkey" FOREIGN KEY ("mergedLeadId") REFERENCES "Lead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadMerge" ADD CONSTRAINT "LeadMerge_mergedById_fkey" FOREIGN KEY ("mergedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
