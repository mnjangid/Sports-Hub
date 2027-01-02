-- AlterTable
ALTER TABLE "ScoreEvent"
ADD COLUMN "fielderId" UUID,
ADD COLUMN "assistFielderId" UUID;

-- AddForeignKey
ALTER TABLE "ScoreEvent" ADD CONSTRAINT "ScoreEvent_fielderId_fkey" FOREIGN KEY ("fielderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoreEvent" ADD CONSTRAINT "ScoreEvent_assistFielderId_fkey" FOREIGN KEY ("assistFielderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
