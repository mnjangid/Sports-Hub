-- AlterTable
ALTER TABLE "ScoreEvent"
ADD COLUMN "previousStrikerId" UUID,
ADD COLUMN "previousNonStrikerId" UUID,
ADD COLUMN "previousBowlerId" UUID,
ADD COLUMN "completedInnings" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "isUndone" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "undoneAt" TIMESTAMPTZ(3),
ADD COLUMN "undoneBy" UUID;

-- CreateIndex
CREATE INDEX "ScoreEvent_inningsId_isUndone_sequenceNumber_idx" ON "ScoreEvent"("inningsId", "isUndone", "sequenceNumber");

-- AddForeignKey
ALTER TABLE "ScoreEvent" ADD CONSTRAINT "ScoreEvent_previousStrikerId_fkey" FOREIGN KEY ("previousStrikerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoreEvent" ADD CONSTRAINT "ScoreEvent_previousNonStrikerId_fkey" FOREIGN KEY ("previousNonStrikerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoreEvent" ADD CONSTRAINT "ScoreEvent_previousBowlerId_fkey" FOREIGN KEY ("previousBowlerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoreEvent" ADD CONSTRAINT "ScoreEvent_undoneBy_fkey" FOREIGN KEY ("undoneBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
